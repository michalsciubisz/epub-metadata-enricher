"use strict";

Studio.createSources = function (app) {
    const {state} = app;
    const {byId, copyText, notify, titleWithAuthors, translate} = app.ui;

    const sourceInputs = ["lc-url", "gr-url", "opf-path"].map(byId);
    const sourceToggles = ["lc-enabled", "gr-enabled"].map(byId);
    const clearButtons = [...document.querySelectorAll("[data-source]")];
    const extractButton = byId("extract");
    const skipResults = byId("skip-results");

    const opfPathInput = byId("opf-path");
    const sourceCopyTitle = byId("source-copy-title");
    const sourceCopyTitleAuthors = byId("source-copy-title-authors");
    let sourceBook = {};
    let sourceBookTimer;
    let sourceBookRequest;

    let sourceSnapshot = [];
    function allowReset() {
        return !state.dirty || confirm(translate("Odrzucić niezapisane zmiany?", "Discard unsaved changes?"));
    }
    function rememberSources() {
        sourceSnapshot = [...sourceInputs.map(el => el.value), ...sourceToggles.map(el => el.checked)];
    }
    function guardReset() {
        if (!allowReset()) {
            sourceInputs.forEach((el,i) => el.value = sourceSnapshot[i]);
            sourceToggles.forEach((el,i) => el.checked = sourceSnapshot[i+sourceInputs.length]);
            return false;
        }
        rememberSources();
        return true;
    }
    window.addEventListener("beforeunload", event => {
        if (state.dirty) { event.preventDefault(); event.returnValue = true; }
    });
    rememberSources();

    function setSourceBook(book = {}) {
        window.clearTimeout(sourceBookTimer);
        sourceBookRequest?.abort();
        sourceBookRequest = undefined;
        sourceBook = book;
        sourceCopyTitle.disabled = !book.title;
        sourceCopyTitleAuthors.disabled = !titleWithAuthors(book);
    }

    function scheduleSourceBookRead() {
        setSourceBook();
        const path = opfPathInput.value.trim();
        if (!path) return;

        sourceBookTimer = window.setTimeout(async () => {
            const request = new AbortController();
            sourceBookRequest = request;
            try {
                const {current} = await app.api.calibreRequest("read", {path}, request.signal);
                if (!request.signal.aborted && opfPathInput.value.trim() === path) {
                    setSourceBook({title: current["Tytuł"], authors: current["Autorzy"]});
                }
            } catch {
                // Incomplete or invalid paths leave the copy buttons unavailable.
            } finally {
                if (sourceBookRequest === request) sourceBookRequest = undefined;
            }
        }, 300);
    }

    sourceCopyTitle.addEventListener("click", () => copyText(sourceBook.title));
    sourceCopyTitleAuthors.addEventListener("click", () => copyText(titleWithAuthors(sourceBook)));

    function lockInputs(locked) {
        for (const control of [...sourceInputs, ...sourceToggles, ...clearButtons, byId("refresh-source-links"), extractButton]) {
            control.disabled = locked;
        }
        app.profiles.lock(locked);
    }

    for (const input of sourceInputs) {
        input.addEventListener("input", () => {
            if (!guardReset()) return;
            if (input === opfPathInput) {
                state.reportSelection = undefined;
                scheduleSourceBookRead();
            }
            app.comparison.resetReview();
        });
    }
    for (const toggle of sourceToggles) {
        toggle.addEventListener("change", () => { if (guardReset()) app.comparison.resetReview(); });
    }
    function clearSourceUrl(source) {
        const input = byId(source + "-url");
        input.value = "";
        input.dispatchEvent(new Event("input", {bubbles: true}));
    }

    for (const button of clearButtons) {
        button.addEventListener("click", () => clearSourceUrl(button.dataset.source));
    }

    function goodreadsWarning(data) {
        if (!data.goodreads_error) return "";
        const message = translate(data.goodreads_error, "Goodreads metadata could not be loaded.");
        if (!data.goodreads_retry_after) return message;
        const retryAt = new Date(Date.now() + data.goodreads_retry_after * 1000);
        const time = retryAt.toLocaleTimeString(translate("pl-PL", "en"));
        return message + " " + translate("Ponów po " + time + ".", "Try again after " + time + ".");
    }

    window.addEventListener("calibre-metadata-links-refreshed", (event) => {
        notify(event.detail?.updated
            ? translate("Podmieniono linki z otwartych kart.", "Links replaced from open tabs.")
            : translate("Nie znaleziono jednoznacznej karty z książką dla aktywnych źródeł.", "No single open book tab was found for any enabled source."));
    });

    function readBrowserPages() {
        const id = extractButton.dataset.browserCapture;
        delete extractButton.dataset.browserCapture;
        if (!id) return Promise.resolve({});
        return new Promise((resolve) => {
            function receive(event) {
                if (event.detail?.id !== id) return;
                window.clearTimeout(timeout);
                window.removeEventListener("calibre-metadata-pages", receive);
                resolve(event.detail.pages);
            }
            const timeout = window.setTimeout(() => {
                window.removeEventListener("calibre-metadata-pages", receive);
                resolve({});
            }, 4000);
            window.addEventListener("calibre-metadata-pages", receive);
        });
    }

    extractButton.addEventListener("click", async () => {
        const useLc = app.profiles.allowed("lc") && byId("lc-enabled").checked;
        const useGr = app.profiles.allowed("gr") && byId("gr-enabled").checked;
        const activeInputs = [useLc && byId("lc-url"), useGr && byId("gr-url"), byId("opf-path")];
        const invalid = activeInputs.find((input) => input && !input.validity.valid);
        if (invalid) {
            invalid.focus();
            notify(invalid.validationMessage, 7500);
            return;
        }
        const path = byId("opf-path").value.trim();
        const origin = state.reportSelection?.folder === path ? state.reportSelection : undefined;
        const lc = useLc ? byId("lc-url").value.trim() : "";
        const gr = useGr ? byId("gr-url").value.trim() : "";
        const hasSources = Boolean(lc || gr);
        if (!hasSources && !path) {
            notify(translate("Podaj link do książki lub ścieżkę Calibre.", "Enter a book URL or a Calibre path."), 7500);
            return;
        }
        if (!allowReset()) return;
        window.clearTimeout(sourceBookTimer);
        rememberSources();
        lockInputs(true);
        notify(!hasSources
            ? translate("Wczytuję dane Calibre…", "Loading Calibre metadata…")
            : path
                ? translate("Pobieram strony i wczytuję dane Calibre…", "Downloading pages and loading Calibre metadata…")
                : translate("Pobieram strony…", "Downloading pages…"));
        try {
            const payload = {
                "lc-url": lc,
                "gr-url": gr,
                path,
                browser_pages: hasSources ? await readBrowserPages() : {},
            };

            const {ok, data} = await app.api.extract(payload);
            const warning = goodreadsWarning(data);
            if (!ok) {
                if (data.goodreads_error) {
                    notify(warning + " " + translate("Możesz też podać link do Lubimyczytać.",
                        "You can also provide a Lubimyczytać link."), 7500);
                    return;
                }
                const messages = {
                    "Wklej adres strony książki z Lubimyczytać.": "Paste a Lubimyczytać book URL.",
                    "Wklej adres strony książki z Goodreads.": "Paste a Goodreads book URL.",
                    "Dane muszą mieć od 1 bajtu do 32 MiB.": "The input must be between 1 byte and 32 MiB.",
                };
                notify(translate(data.error || "Nie udało się odczytać metadanych.",
                    messages[data.error] || data.error || "Could not extract metadata."), 7500);
                return;
            }
            app.comparison.resetReview();
            app.profiles.resolve(data);
            app.metadata.renderEditions(data);
            for (const [label, input] of app.metadata.fields) {
                input.value = data.fields[label] || "";
            }
            byId("f-date").value = data.fields["Data wydania"] || data.fields["Published on"] || "";
            app.metadata.filterMetadata();
            state.fetchedSources = [["lc", "Lubimyczytać"], ["gr", "Goodreads"]]
                .filter(([key]) => data.fields.source_titles?.[key])
                .map(([, name]) => name);
            app.metadata.renderMetadataSources();
            for (const prefix of ["lc", "gr"]) {
                const link = byId(prefix + "-images");
                const title = data.fields.source_titles?.[prefix];
                link.hidden = !title;
                if (title) {
                    link.href = app.metadata.imageSearchUrl(title + (prefix === "lc" ? " okładka książki" : " book cover"));
                }
            }
            byId("results").hidden = !hasSources;
            state.calibreRecord = data.record;
            if (state.calibreRecord) {
                state.reviewedPath = path;
                state.reviewedReportSelection = origin;
                byId("sync-panel").hidden = false;
                app.comparison.renderCalibreReview();
            }
            app.metadata.preview();
            app.navigation.updateWorkflowNavigation();
            app.navigation.navigate(hasSources && !(skipResults.checked && state.calibreRecord) ? "results" : "sync-panel");
            const isbnWarning = data.warning
                ? translate(data.warning, "Check the source details and ISBN before saving.") : "";
            const browserSources = data.browser_sources?.map((key) => key === "gr" ? "Goodreads" : "Lubimyczytać");
            const browserStatus = browserSources?.length ? translate("Wczytano z otwartych kart: ",
                "Loaded from open tabs: ") + browserSources.join(", ") + "." : "";
            const notice = [browserStatus, warning, isbnWarning].filter(Boolean).join(" ");
            const ready = hasSources
                ? translate("Metadane gotowe do sprawdzenia.", "Metadata ready for review.")
                : translate("Wczytano bieżące metadane Calibre.", "Current Calibre metadata loaded.");
            notify(notice || ready,
                warning || isbnWarning ? 7500 : 4500);
        } catch {
            notify(translate("Nie udało się połączyć z aplikacją. Sprawdź, czy main.py działa.",
                "Could not connect to the app. Check that main.py is running."), 7500);
        } finally {
            lockInputs(false);
        }
    });

    function openBook(book, direct = false) {
        if (opfPathInput.disabled || !allowReset()) return;
        state.dirty = false;
        clearSourceUrl("gr");
        clearSourceUrl("lc");
        opfPathInput.value = book.folder;
        opfPathInput.dispatchEvent(new Event("input",{bubbles:true}));
        setSourceBook(book);
        if (!direct) state.reportSelection = {folder:book.folder,root:state.reportData.library_root,field:app.library.reportField.value,scroll:window.scrollY};
        app.navigation.navigate("sources", false);
        if (direct) extractButton.click();
        else byId(app.profiles.allowed("gr") ? "gr-url" : "lc-url").focus();
    }

    return {
        sourceInputs, opfPathInput, allowReset, rememberSources, setSourceBook, lockInputs, openBook
    };
};
