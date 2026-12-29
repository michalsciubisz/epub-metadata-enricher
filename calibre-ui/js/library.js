"use strict";

Studio.createLibrary = function (app) {
    const {state} = app;
    const {byId, copyField, copyText, localized, node, notify, reportButton, titleWithAuthors, translate} = app.ui;

    const reportField = byId("report-field");
    const reportSearch = byId("report-search");
    const reportBooks = byId("report-books");

    let reportLimit = 60;

    for (const [, , entries] of app.metadata.groups) {
        for (const [label, labelEn, , , dataKey = label] of entries) {
            const option = new Option(label, dataKey, false, dataKey === "Tytuł oryginału");
            reportField.add(option);
            localized.push(() => { option.textContent = translate(label, labelEn); });
        }
    }
    let preferredField = "Tytuł oryginału";
    reportField.value = preferredField;

    // A stale OPF can lack a column that becomes available after synchronization.
    function setAvailableFields(unavailable) {
        for (const option of reportField.options) option.disabled = unavailable.includes(option.value);
        reportField.value = unavailable.includes(preferredField) ? "pending" : preferredField;
    }

    const auditLabels = {
        all: ["Wszystkie książki","All books"], pending:["Do uzupełnienia","Needs attention"],
        cover_low:["Niska rozdzielczość","Low resolution"],cover_missing:["Brak okładki","Missing cover"],
        cover_error:["Błąd okładki","Cover error"],cover_large:["Ponad 10 MiB","Over 10 MiB"],
        short:["Krótki opis","Short description"],duplicate:["Możliwe duplikaty","Possible duplicates"],
        isbn_missing:["Brak ISBN","Missing ISBN"],isbn_invalid:["Błędny ISBN","Invalid ISBN"],
        ebook_missing:["Brak pliku książki","Missing ebook"]
    };
    for (const [key,label] of Object.entries(auditLabels)) {
        const option = new Option(translate(...label),key);
        reportField.add(option);
        localized.push(() => option.textContent = translate(...label));
    }

    function filteredBooks(data, query) {
        return data.books.filter(b => [b.title,b.authors,b.folder,b.isbn].some(v => v?.toLocaleLowerCase().includes(query)));
    }
    function matchesFilter(book, field) {
        return field === "all" || (field === "pending" ? !book.complete : book.issues.includes(field));
    }
    function selectIssues() {
        reportLimit = 60;
        if (state.reportData?.items) state.reportData.books = state.reportData.items.filter(b => matchesFilter(b, reportField.value));
    }
    function moreResults(count) {
        byId("load-more")?.remove();
        byId("report-tools").hidden = !count;
        if (count <= reportLimit) return;
        const more = reportButton("Pokaż kolejne 60", "Next 60", () => {
            reportLimit += 60;
            renderReport();
        });
        more.id = "load-more";
        reportBooks.after(more);
    }

    function renderReport() {
        reportBooks.replaceChildren();
        byId("report-tools").hidden = true;
        byId("report-error-paths").replaceChildren();
        reportSearch.hidden = byId("report-search-label").hidden = !state.reportData?.books.length;
        byId("report-errors").hidden = !state.reportData?.errors.length;
        const summary = byId("report-summary");
        summary.hidden = !state.reportData;
        if (!state.reportData) return;
        const query = reportSearch.value.trim().toLocaleLowerCase();
        const matches = filteredBooks(state.reportData, query);
        const {scanned, errors, books} = state.reportData;
        summary.textContent = translate(
            `Wyniki: ${matches.length} z ${books.length} pozycji · Sprawdzone OPF: ${scanned} · Błędy odczytu: ${errors.length}`,
            `Showing ${matches.length} of ${books.length} records · OPFs checked: ${scanned} · Read errors: ${errors.length}`,
        );
        for (const path of errors) {
            const item = document.createElement("li");
            item.textContent = path;
            byId("report-error-paths").append(item);
        }
        for (const [index, book] of matches.slice(0, reportLimit).entries()) {
            const item = document.createElement("li");
            const title = document.createElement("strong");
            title.textContent = book.title || translate("Bez tytułu", "Untitled");
            const folder = document.createElement("input");
            folder.value = book.folder;
            folder.readOnly = true;
            folder.setAttribute("aria-label", translate("Folder książki", "Book folder"));
            const actions = document.createElement("div");
            actions.className = "report-row-actions";
            for (const [pl, en, value] of [
                ["Kopiuj tytuł", "Copy title", book.title],
                ["Kopiuj tytuł i autora", "Copy title and author", titleWithAuthors(book)],
            ]) {
                const button = reportButton(pl, en, () => copyText(value));
                button.disabled = !value;
                actions.append(button);
            }

            const useBook = reportButton("Użyj w formularzu", "Use in form", () => app.sources.openBook(book));
            if (index === 0) {
                useBook.setAttribute("aria-keyshortcuts", "Control+Shift+9");
                const key = document.createElement("kbd");
                key.textContent = "Ctrl+Shift+9";
                useBook.append(" ", key);
            }
            actions.append(
                reportButton("Kopiuj ścieżkę", "Copy path", (button) =>
                    copyField(folder, translate("Ścieżka folderu", "Folder path"), button)),
                useBook,
            );
            const info = document.createElement("div");
            const author = document.createElement("small");
            author.textContent = book.authors;
            info.append(title, author);
            item.append(info, folder, actions);
            reportBooks.append(item);
        }
        moreResults(matches.length);
    }

    function chooseFilter(key) {
        preferredField = key;
        reportField.value = key;
        if (state.reportData?.items) selectIssues();
        else state.reportData = undefined;
        renderReport();
    }
    reportField.addEventListener("change", () => chooseFilter(reportField.value));
    reportSearch.addEventListener("input", renderReport);

    const reportSync = byId("report-sync");

    async function refreshReport(sync = false, root = "") {
        const controls = [byId("cover-scan"), reportField, byId("report-scan"), reportSync, app.settings.settingsButton, app.settings.reportSettingsButton];
        for (const control of controls) control.disabled = true;
        byId("report").setAttribute("aria-busy", "true");
        notify(sync
            ? translate("Synchronizuję pliki OPF z bazą Calibre…", "Synchronizing OPF files with Calibre…")
            : translate("Skanuję bibliotekę…", "Scanning library…"));
        try {
            state.reportData = await app.api.calibreRequest(sync ? "report-sync" : "report", {
                field: app.metadata.fields.has(reportField.value) ? reportField.value : "Tytuł oryginału", library_root: root,
            });
            if (!sync) reportSearch.value = "";
            setReportRoot(state.reportData.library_root);
            app.audit.showAudit();
            notify(sync
                ? translate("Zakończono synchronizację OPF i odświeżono raport.", "OPF synchronization finished and the report was refreshed.")
                : translate("Skanowanie zakończone.", "Library scan complete."));
        } catch (error) {
            notify(error.message || translate("Operacja nie powiodła się.", "The operation failed."), 7500);
        } finally {
            for (const control of controls) control.disabled = false;
            byId("report").removeAttribute("aria-busy");
            renderReport();
        }
    }

    byId("report-form").addEventListener("submit", (event) => {
        event.preventDefault();
        if (!reportSync.disabled) refreshReport();
    });

    reportSync.addEventListener("click", () => {
        const root = byId("report-root").textContent;
        if (!root) {
            notify(translate("Najpierw wczytaj ścieżkę biblioteki.", "Load the library path first."));
            return;
        }
        const message = translate(
            "Odświeżyć wszystkie kopie metadata.opf z bazy Calibre w folderze:",
            "Regenerate all metadata.opf backups from the Calibre database in:",
        );
        if (window.confirm(message + "\n" + root)) refreshReport(true, root);
    });

    function setReportRoot(root) {
        byId("report-root").textContent = root;
    }

    byId("report-download").onclick = () => {
        const rows = filteredBooks(state.reportData, reportSearch.value.trim().toLocaleLowerCase());
        const csv = [["Title","Authors","ISBN","Width","Height","Issues","Folder"],...rows.map(b =>
            [b.title,b.authors,b.isbn,b.cover?.[0],b.cover?.[1],b.issues?.join(" | "),b.folder])];
        const text = csv.map(row => row.map(value => {
            const s = String(value ?? "");
            return '"' + (/^\s*[=+@-]/.test(s) ? "'" : "") + s.replaceAll('"','""') + '"';
        }).join(";")).join("\r\n");
        const link = node("a");
        link.href = URL.createObjectURL(new Blob(["\ufeff",text],{type:"text/csv;charset=utf-8"}));
        link.download = "metadata-studio.csv";
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href),1000);
    };

    function returnToReport(selection, {applied, current, folder}) {
        if (!state.reportData?.items && state.reportData?.library_root === selection.root) {
            const field = reportField.value;
            const seriesIndex = field === "Numer tomu";
            const relevantChange = applied.includes(field) || (seriesIndex && applied.includes("Seria"));
            const filled = relevantChange && current[field]?.trim() && (!seriesIndex || current["Seria"]?.trim());
            const index = state.reportData.books.findIndex((book) => book.folder === selection.folder);
            if (index !== -1) {
                if (filled) state.reportData.books.splice(index, 1);
                else Object.assign(state.reportData.books[index], {
                    title: current["Tytuł"], authors: current["Autorzy"], folder: folder || selection.folder,
                });
                renderReport();
            }
        }
        app.navigation.navigate("report");
        state.reportSelection = undefined;
        app.sources.setSourceBook();
        for (const input of app.sources.sourceInputs) input.value = "";
        for (const input of app.metadata.fields.values()) input.value = "";
        app.covers.showCover("current-cover", "");
        byId("sync-book").textContent = "";
        app.comparison.resetReview();
        app.metadata.preview();
        if (state.reportData?.library_root === selection.root && reportField.value === selection.field) {
            window.scrollTo(0, selection.scroll);
        }
    }

    return {
        reportField, reportSearch, filteredBooks, selectIssues, setAvailableFields, chooseFilter, renderReport, refreshReport, setReportRoot, returnToReport
    };
};
