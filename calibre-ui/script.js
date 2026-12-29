const groups = [
    ["Dane książki", "Book details", [
        ["Tytuł", "Title", "title"], ["Tytuł oryginału", "Original title", "original"],
        ["Autorzy", "Authors", "authors"], ["Tagi", "Tags", "tags"],
    ]],
    ["Seria i klasyfikacja", "Series and classification", [
        ["Seria", "Series", "series"], ["Numer tomu", "Volume number", "volume"],
        ["Uniwersum", "Universe", "universe"],
    ]],
    ["Informacje o wydaniu", "Edition details", [
        ["Liczba stron", "Page count", "pages"], ["Wydawca", "Publisher", "publisher"],
        ["Data wydania", "Publication date", "date"], ["Język", "Language", "language"],
    ]],
    ["Identyfikatory", "Identifiers", [["Identyfikatory", "Identifiers", "ids", 3, "Ids"]]],
    ["Opis książki", "Book description", [["Opis", "Description", "description", 4]]],
];

const byId = (id) => document.getElementById(id);
const fields = new Map();
const copyIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>';
const languageSelect = byId("language");
const translate = (pl, en) => languageSelect.value === "en" ? en : pl;
const localized = [];
let toastTimer;
let calibreRecord;
let fetchedSources = [];
function notify(message, duration = 4500) {
    const toast = byId("toast");
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
        toast.classList.remove("show");
        toast.textContent = "";
    }, duration);
}

async function copyText(value) {
    try {
        await navigator.clipboard.writeText(value);
        notify(translate("Skopiowano tekst.", "Text copied."));
    } catch {
        notify(translate("Nie udało się skopiować tekstu.", "Could not copy the text."));
    }
}

function titleWithAuthors({title, authors}) {
    return [title, authors].filter(Boolean).join(" ");
}

async function copyField(input, label, button) {
    if (!input.value) {
        notify(translate("Brak wartości w polu „" + label + "”.", "No value in “" + label + "”."));
        return;
    }
    try {
        await navigator.clipboard.writeText(input.value);
        button.classList.add("copied");
        notify(translate("Skopiowano pole „" + label + "”.", "Copied “" + label + "”."));
        setTimeout(() => button.classList.remove("copied"), 1200);
    } catch {
        input.focus();
        input.select();
        notify(translate("Tekst zaznaczony. Skopiuj go przez Ctrl+C.", "Text selected. Press Ctrl+C to copy it."));
    }
}

for (const [heading, headingEn, entries] of groups) {
    const group = document.createElement("div");
    group.className = heading === "Opis książki" ? "group full" : "group";
    const title = document.createElement("h3");
    localized.push(() => { title.textContent = translate(heading, headingEn); });
    group.append(title);
    for (const [label, labelEn, key, rows, dataKey = label] of entries) {
        const row = document.createElement("div");
        row.className = rows ? "field long" : "field";
        const caption = document.createElement("label");
        const input = document.createElement(rows ? "textarea" : "input");
        input.id = "f-" + key;
        if (rows) input.rows = rows;
        caption.htmlFor = input.id;
        const copy = document.createElement("button");
        copy.className = "copy";
        copy.innerHTML = copyIcon;
        localized.push(() => {
            const name = translate(label, labelEn);
            caption.textContent = name;
            input.placeholder = translate("Brak danych", "No data");
            copy.title = translate("Kopiuj pole „" + name + "”", "Copy “" + name + "”");
            copy.setAttribute("aria-label", copy.title);
        });
        copy.addEventListener("click", () => copyField(input, translate(label, labelEn), copy));
        fields.set(dataKey, input);
        row.append(caption, input, copy);
        group.append(row);
    }
    byId("fields").append(group);
}

function imageSearchUrl(query) {
    return "https://www.google.com/search?" + new URLSearchParams({tbm: "isch", q: query});
}

function updateCoverSearch(current = {}) {
    const link = byId("cover-images");
    const title = byId("f-title").value.trim() || current["Tytuł"]?.trim();
    const authors = byId("f-authors").value.trim() || current["Autorzy"]?.trim();
    link.hidden = !title;
    if (title) {
        const query = [title, authors, translate("okładka książki", "book cover")].filter(Boolean).join(" ");
        link.href = imageSearchUrl(query);
    } else {
        link.removeAttribute("href");
    }
}

function preview() {
    byId("book-title").textContent = byId("f-title").value || translate("Bez tytułu", "Untitled");
    const date = byId("f-date").value;
    const series = [byId("f-series").value, byId("f-volume").value].filter(Boolean).join(" ");
    byId("book-sub").textContent = [
        byId("f-authors").value, date.match(/\b[0-9]{4}\b/)?.[0], series,
    ].filter(Boolean).join(" · ");
    updateCoverSearch(calibreRecord?.current);
}
byId("fields").addEventListener("input", preview);

const sourceInputs = ["lc-url", "gr-url", "opf-path"].map(byId);
const sourceToggles = ["lc-enabled", "gr-enabled"].map(byId);
const clearButtons = [...document.querySelectorAll("[data-source]")];
const extractButton = byId("extract");
const skipResults = byId("skip-results");
let reportSelection;
let reviewedReportSelection;
const opfPathInput = byId("opf-path");
const sourceCopyTitle = byId("source-copy-title");
const sourceCopyTitleAuthors = byId("source-copy-title-authors");
let sourceBook = {};
let sourceBookTimer;
let sourceBookRequest;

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
            const {current} = await calibreRequest("read", {path}, request.signal);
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
}

for (const input of sourceInputs) {
    input.addEventListener("input", () => {
        if (input === opfPathInput) {
            reportSelection = undefined;
            scheduleSourceBookRead();
        }
        resetReview();
    });
}
for (const toggle of sourceToggles) {
    toggle.addEventListener("change", resetReview);
}
function clearSourceUrl(source) {
    const input = byId(source + "-url");
    input.value = "";
    input.dispatchEvent(new Event("input", {bubbles: true}));
}

for (const button of clearButtons) {
    button.addEventListener("click", () => clearSourceUrl(button.dataset.source));
}

byId("theme").addEventListener("click", () => {
    const dark = document.documentElement.dataset.theme !== "dark";
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    byId("theme").setAttribute("aria-pressed", String(dark));
});

for (const node of document.querySelectorAll("[data-en]")) {
    const polish = node.textContent;
    localized.push(() => { node.textContent = translate(polish, node.dataset.en); });
}
for (const node of document.querySelectorAll("[data-placeholder-en]")) {
    const polish = node.placeholder;
    localized.push(() => { node.placeholder = translate(polish, node.dataset.placeholderEn); });
}

function updateLanguage() {
    document.documentElement.lang = languageSelect.value;
    document.title = translate("Metadane do Calibre", "Metadata for Calibre");
    localized.forEach((update) => update());
    renderMetadataSources();
    preview();
}
languageSelect.addEventListener("change", updateLanguage);
updateLanguage();

function renderMetadataSources() {
    const source = byId("metadata-sources");
    source.hidden = fetchedSources.length === 0;
    source.textContent = fetchedSources.length
        ? translate("Pobrano z ", "Fetched from ") + fetchedSources.join(translate(" i ", " and ")) + "."
        : "";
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
    const useLc = byId("lc-enabled").checked;
    const useGr = byId("gr-enabled").checked;
    const activeInputs = [useLc && byId("lc-url"), useGr && byId("gr-url"), byId("opf-path")];
    const invalid = activeInputs.find((input) => input && !input.validity.valid);
    if (invalid) {
        invalid.focus();
        notify(invalid.validationMessage, 7500);
        return;
    }
    const path = byId("opf-path").value.trim();
    const origin = reportSelection?.folder === path ? reportSelection : undefined;
    const lc = useLc ? byId("lc-url").value.trim() : "";
    const gr = useGr ? byId("gr-url").value.trim() : "";
    const hasSources = Boolean(lc || gr);
    if (!hasSources && !path) {
        notify(translate("Podaj link do książki lub ścieżkę Calibre.", "Enter a book URL or a Calibre path."), 7500);
        return;
    }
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
        const response = await fetch("/api/extract", {
            method: "POST",
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify(payload),
        });
        const data = await response.json();
        const warning = goodreadsWarning(data);
        if (!response.ok) {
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
        resetReview();
        for (const [label, input] of fields) {
            input.value = data.fields[label] || "";
        }
        byId("f-date").value = data.fields["Data wydania"] || data.fields["Published on"] || "";
        fetchedSources = [["lc", "Lubimyczytać"], ["gr", "Goodreads"]]
            .filter(([key]) => data.fields.source_titles?.[key])
            .map(([, name]) => name);
        renderMetadataSources();
        for (const prefix of ["lc", "gr"]) {
            const link = byId(prefix + "-images");
            const title = data.fields.source_titles?.[prefix];
            link.hidden = !title;
            if (title) {
                link.href = imageSearchUrl(title + (prefix === "lc" ? " okładka książki" : " book cover"));
            }
        }
        byId("results").hidden = !hasSources;
        calibreRecord = data.record;
        if (calibreRecord) {
            reviewedPath = path;
            reviewedReportSelection = origin;
            byId("sync-panel").hidden = false;
            renderCalibreReview();
        }
        preview();
        updateWorkflowNavigation();
        navigate(hasSources && !(skipResults.checked && calibreRecord) ? "results" : "sync-panel");
        const source = lc ? "Lubimyczytać" : "Goodreads";
        const isbnWarning = data.warning
            ? translate(data.warning, source + ": no unambiguous valid ISBN found.") : "";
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

let reviewedPath;
let replacementCover = "";
let saving = false;
const coverFile = byId("cover-file");

function showCover(id, base64, mime = "image/jpeg") {
    const image = byId(id);
    const button = byId(id + "-button");
    const size = byId(id + "-size");
    const source = base64 ? `data:${mime};base64,${base64}` : "";
    if (source && image.getAttribute("src") === source) return;
    button.hidden = true;
    size.hidden = true;
    if (source) image.src = source;
    else image.removeAttribute("src");
}

const coverDialog = byId("cover-dialog");
const largeCover = byId("cover-large");
const coverScale = byId("cover-scale");

for (const id of ["current-cover", "new-cover"]) {
    const image = byId(id);
    const button = byId(id + "-button");
    const size = byId(id + "-size");
    image.addEventListener("load", () => {
        if (!image.naturalWidth) return;
        size.textContent = image.naturalWidth + " × " + image.naturalHeight + " px";
        size.hidden = false;
        button.hidden = false;
    });
    button.addEventListener("click", () => {
        largeCover.src = image.src;
        byId("cover-dialog-size").textContent = size.textContent;
        coverDialog.classList.remove("actual-size");
        coverScale.setAttribute("aria-pressed", "false");
        coverDialog.showModal();
        coverDialog.querySelector(".cover-stage").scrollTo(0, 0);
    });
}

coverScale.addEventListener("click", () => {
    const actualSize = coverDialog.classList.toggle("actual-size");
    coverScale.setAttribute("aria-pressed", String(actualSize));
});
coverDialog.addEventListener("close", () => largeCover.removeAttribute("src"));


function clearReplacement() {
    coverFile.value = "";
    replacementCover = "";
    byId("cover-pick").checked = false;
    byId("cover-pick").disabled = true;
    updateReviewState();
    showCover("new-cover", "");
}

coverFile.addEventListener("change", () => {
    const file = coverFile.files[0];
    replacementCover = "";
    byId("cover-pick").checked = false;
    byId("cover-pick").disabled = true;
    updateReviewState();
    showCover("new-cover", "");
    if (!file) return;
    if (!/\.(jpe?g|webp)$/i.test(file.name) || file.size > 10 * 1024 * 1024) {
        clearReplacement();
        notify(translate("Wybierz JPG lub WebP o rozmiarze do 10 MiB.", "Choose a JPG or WebP up to 10 MiB."), 7500);
        return;
    }
    const reader = new FileReader();
    reader.addEventListener("load", async () => {
        if (coverFile.files[0] !== file) return;
        const data = reader.result.split(",", 2)[1] || "";
        const header = atob(data.slice(0, 16));
        const isWebp = header.startsWith("RIFF") && header.slice(8, 12) === "WEBP";
        if (!data.startsWith("/9j/") && !isWebp) {
            clearReplacement();
            notify(translate("Plik nie jest obrazem JPG ani WebP.", "This file is neither a JPG nor a WebP image."), 7500);
            return;
        }
        showCover("new-cover", data, isWebp ? "image/webp" : "image/jpeg");
        try {
            await byId("new-cover").decode();
        } catch {
            if (coverFile.files[0] === file) {
                clearReplacement();
                notify(translate("Nie udało się odczytać obrazu.", "Could not decode the image."), 7500);
            }
            return;
        }
        if (coverFile.files[0] !== file) return;
        replacementCover = data;
        updateReviewState();
    });
    reader.addEventListener("error", () => {
        if (coverFile.files[0] === file) {
            clearReplacement();
            notify(translate("Nie udało się odczytać pliku okładki.", "Could not read the cover file."), 7500);
        }
    });
    reader.readAsDataURL(file);
});
const reviewFields = new Map();

async function calibreRequest(action, data, signal) {
    const response = await fetch("/api/calibre/" + action, data === undefined ? undefined : {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify(data),
        signal,
    });
    const result = await response.json();
    if (!response.ok) {
        const message = result.code === "book_folder_in_use"
            ? translate(result.error, "Windows has locked the book folder. Close its preview or the program using it, then load the record again before retrying. To save only the other fields, deselect Title and Authors.")
            : result.error;
        throw new Error(message);
    }
    return result;
}

function renderCalibreReview(selected) {
    const container = byId("sync-fields");
    container.replaceChildren();
    reviewFields.clear();
    const current = calibreRecord.current;
    setSourceBook({title: current["Tytuł"], authors: current["Autorzy"]});
    showCover("current-cover", calibreRecord.cover);
    byId("no-cover").hidden = Boolean(calibreRecord.cover);
    byId("sync-book").textContent = [current["Tytuł"], current["Autorzy"], "ID " + calibreRecord.id]
        .filter(Boolean).join(" · ");
    for (const [heading, headingEn, entries] of groups) {
        const section = document.createElement("section");
        section.className = "sync-group";
        const groupTitle = document.createElement("h4");
        groupTitle.textContent = translate(heading, headingEn);
        section.append(groupTitle);
        container.append(section);
        for (const [label, en, key, , dataKey = label] of entries) {
            if (!(dataKey in current)) continue;
            const row = document.createElement("div");
            row.className = "sync-row";
            const pick = document.createElement("input");
            pick.type = "checkbox";
            pick.id = "sync-" + key;
            pick.checked = selected === undefined || selected.has(dataKey);
            const caption = document.createElement("span");
            caption.textContent = translate(label, en);
            const before = document.createElement("div");
            const beforeLabel = document.createElement("span");
            beforeLabel.className = "muted mini sync-label";
            beforeLabel.textContent = translate("W Calibre", "In Calibre");
            const existing = document.createElement("div");
            existing.className = "sync-existing";
            existing.textContent = current[dataKey] || translate("Brak danych", "No data");
            before.append(beforeLabel, existing);
            const after = document.createElement("label");
            const afterLabel = document.createElement("span");
            afterLabel.className = "muted mini sync-label";
            afterLabel.textContent = translate("Propozycja", "Proposed value");
            const proposal = fields.get(dataKey);
            const edit = document.createElement(key === "description" || key === "ids" ? "textarea" : "input");
            edit.value = proposal.value;
            edit.setAttribute("aria-label", afterLabel.textContent + " · " + caption.textContent);
            edit.addEventListener("input", () => { proposal.value = edit.value; preview(); updateReviewState(); });
            pick.addEventListener("change", updateReviewState);
            after.append(afterLabel, edit);
            const choice = document.createElement("div");
            choice.className = "sync-choice";
            const choiceText = document.createElement("div");
            const badge = document.createElement("span");
            badge.className = "sync-state";
            const pickLabel = document.createElement("label");
            pickLabel.className = "row-pick";
            const decision = document.createElement("span");
            pickLabel.append(pick, decision);
            pick.setAttribute("aria-label", translate("Zapisz pole: ", "Save field: ") + caption.textContent);
            choiceText.append(caption, badge, pickLabel);
            choice.append(choiceText);
            row.append(choice, before, after);
            section.append(row);
            reviewFields.set(dataKey, {pick, edit, row, badge, caption, decision, current: current[dataKey], description: key === "description"});
        }
    }
    renderReviewJumps(container);
    byId("sync-review").hidden = false;
    updateCoverSearch(current);
    updateReviewState();
}

function refreshCalibreReview() {
    if (!calibreRecord) return;
    const selected = new Set([...reviewFields].filter(([, row]) => row.pick.checked).map(([key]) => key));
    renderCalibreReview(selected);
}

byId("language").addEventListener("change", refreshCalibreReview);
byId("fields").addEventListener("input", (event) => {
    for (const [key, row] of reviewFields) {
        if (fields.get(key) === event.target) row.edit.value = event.target.value;
    }
    updateReviewState();
});
function fieldState(field) {
    const before = String(field.current ?? "").trim();
    const after = field.description ? field.edit.value.trim().replace(/\s+/g, " ") : field.edit.value.trim();
    return !after ? "empty" : before === after ? "same" : !before ? "missing" : "changed";
}
function updateReviewState() {
    const labels = {empty: ["Brak propozycji", "No proposal"], same: ["Bez zmian", "Unchanged"], missing: ["Do uzupełnienia", "Missing value"], changed: ["Różnica", "Changed"]};
    const query = byId("review-search").value.trim().toLocaleLowerCase();
    let available = 0, selected = 0, missing = 0, changed = 0, selectedMissing = 0;
    for (const field of reviewFields.values()) {
        const state = fieldState(field);
        const eligible = state === "missing" || state === "changed";
        if (!eligible) field.pick.checked = false;
        field.pick.disabled = saving || !eligible;
        field.edit.disabled = saving;
        field.row.dataset.state = state;
        field.row.classList.toggle("selected", field.pick.checked);
        field.badge.textContent = translate(...labels[state]);
        const matches = [field.caption.textContent, field.current, field.edit.value]
            .join(" ").toLocaleLowerCase().includes(query);
        field.row.hidden = (!matches || (byId("sync-filter").checked && !eligible))
            && document.activeElement !== field.edit;
        const decision = !eligible ? ["Niedostępne", "Unavailable"]
            : field.pick.checked ? ["Do zapisu", "Save"] : ["Pomiń", "Skip"];
        field.decision.textContent = translate(...decision);
        missing += Number(state === "missing");
        changed += Number(state === "changed");
        selectedMissing += Number(state === "missing" && field.pick.checked);
        available += Number(eligible);
        selected += Number(field.pick.checked);
    }
    for (const group of byId("sync-fields").querySelectorAll(".sync-group")) {
        group.hidden = ![...group.querySelectorAll(".sync-row")].some(row => !row.hidden);
    }
    const coverPick = byId("cover-pick");
    if (!replacementCover) coverPick.checked = false;
    coverPick.disabled = saving || !replacementCover;
    byId("sync-count").textContent = translate(`Pola z różnicami: ${available} z ${reviewFields.size}`, `Fields with changes: ${available} of ${reviewFields.size}`);
    byId("sync-summary").textContent = translate(`Wybrano: ${selected} pól${coverPick.checked ? " + okładka" : ""}`, `Selected: ${selected} fields${coverPick.checked ? " + cover" : ""}`);
    byId("sync-save").disabled = saving || (!selected && !coverPick.checked);
    for (const id of ["sync-select-all", "sync-select-missing", "sync-clear", "sync-filter"]) byId(id).disabled = saving;
    byId("stat-missing").textContent = missing;
    byId("stat-changed").textContent = changed;
    byId("stat-selected").textContent = selected;
    byId("review-empty").hidden = !reviewFields.size || !!byId("sync-fields").querySelector(".sync-row:not([hidden])");
    byId("sync-select-all").setAttribute("aria-pressed", String(available > 0 && selected === available));
    byId("sync-select-missing").setAttribute("aria-pressed", String(missing > 0 && selected === missing && selectedMissing === missing));
    byId("sync-clear").setAttribute("aria-pressed", String(selected === 0 && !coverPick.checked));
    byId("review-search").disabled = saving;
    updateReviewJumps();
    byId("language").disabled = saving;
    for (const input of fields.values()) input.disabled = saving;
}
for (const [id, mode] of [["sync-select-all", "all"], ["sync-select-missing", "missing"], ["sync-clear", "none"]]) {
    byId(id).addEventListener("click", () => {
        for (const field of reviewFields.values()) {
            const state = fieldState(field);
            field.pick.checked = mode === "all" ? ["missing", "changed"].includes(state) : mode === "missing" && state === "missing";
        }
        if (mode === "none") byId("cover-pick").checked = false;
        updateReviewState();
    });
}
byId("sync-filter").addEventListener("change", () => {
    updateReviewState();
    if (byId("sync-filter").checked && !byId("sync-fields").querySelector(".sync-row:not([hidden])")) {
        notify(translate("Brak różnic do wyświetlenia.", "No differences to display."));
    }
});
byId("cover-pick").addEventListener("change", updateReviewState);
byId("sync-fields").addEventListener("focusout", () => setTimeout(updateReviewState, 0));
function resetReview() {
    calibreRecord = undefined;
    fetchedSources = [];
    renderMetadataSources();
    reviewedPath = undefined;
    reviewedReportSelection = undefined;
    reviewFields.clear();
    byId("sync-fields").replaceChildren();
    byId("sync-filter").checked = false;
    byId("review-search").value = "";
    byId("metadata-search").value = "";
    filterMetadata();
    clearReplacement();
    byId("sync-panel").hidden = true;
    byId("sync-review").hidden = true;
    byId("results").hidden = true;
    byId("lc-images").hidden = true;
    byId("gr-images").hidden = true;
    updateWorkflowNavigation();
}

byId("sync-save").addEventListener("click", async () => {
    if (saving || !calibreRecord) return;
    const chosen = Object.fromEntries([...reviewFields]
        .filter(([, row]) => row.pick.checked && ["missing", "changed"].includes(fieldState(row)))
        .map(([key, row]) => [key, row.edit.value]));
    const chosenCover = byId("cover-pick").checked ? replacementCover : "";
    if (!Object.keys(chosen).length && !chosenCover) {
        notify(translate("Zaznacz pole lub potwierdź podmianę okładki.", "Select a field or approve the cover replacement."), 7500);
        return;
    }
    saving = true;
    updateReviewState();
    lockInputs(true);
    coverFile.disabled = true;
    try {
        calibreRecord = await calibreRequest("save", {path: reviewedPath, revision: calibreRecord.revision, fields: chosen, cover: chosenCover});
        if (calibreRecord.folder) reviewedPath = calibreRecord.folder;
        clearReplacement();
        renderCalibreReview(new Set());
        refreshContext();
        const saved = calibreRecord.applied.length > 0;
        if (saved && reviewedReportSelection) {
            returnToReport(reviewedReportSelection, calibreRecord);
        }
        notify(saved
            ? translate("Zapisano metadane w Calibre.", "Metadata saved to Calibre.")
            : translate("Wybrane pola nie wymagały aktualizacji.", "The selected fields did not need updating."));
    } catch (error) {
        notify(error.message, 7500);
    } finally {
        saving = false;
        updateReviewState();
        lockInputs(false);
        coverFile.disabled = false;
    }
});


updateReviewState();

const reportField = byId("report-field");
const reportSearch = byId("report-search");
const reportBooks = byId("report-books");
let reportData;

function returnToReport(selection, {applied, current, folder}) {
    if (reportData?.library_root === selection.root) {
        const field = reportField.value;
        const seriesIndex = field === "Numer tomu";
        const relevantChange = applied.includes(field) || (seriesIndex && applied.includes("Seria"));
        const filled = relevantChange && current[field]?.trim() && (!seriesIndex || current["Seria"]?.trim());
        const index = reportData.books.findIndex((book) => book.folder === selection.folder);
        if (index !== -1) {
            if (filled) reportData.books.splice(index, 1);
            else Object.assign(reportData.books[index], {
                title: current["Tytuł"], authors: current["Autorzy"], folder: folder || selection.folder,
            });
            renderReport();
        }
    }
    navigate("report");
    reportSelection = undefined;
    setSourceBook();
    for (const input of sourceInputs) input.value = "";
    for (const input of fields.values()) input.value = "";
    showCover("current-cover", "");
    byId("sync-book").textContent = "";
    resetReview();
    preview();
    if (reportData?.library_root === selection.root && reportField.value === selection.field) {
        window.scrollTo(0, selection.scroll);
    }
}

for (const [, , entries] of groups) {
    for (const [label, labelEn, , , dataKey = label] of entries) {
        const option = new Option(label, dataKey, false, dataKey === "Tytuł oryginału");
        reportField.add(option);
        localized.push(() => { option.textContent = translate(label, labelEn); });
    }
}
reportField.value = "Tytuł oryginału";

function reportButton(pl, en, action) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "textbtn";
    button.textContent = translate(pl, en);
    button.addEventListener("click", () => action(button));
    return button;
}

function renderReport() {
    reportBooks.replaceChildren();
    byId("report-error-paths").replaceChildren();
    reportSearch.hidden = byId("report-search-label").hidden = !reportData?.books.length;
    byId("report-errors").hidden = !reportData?.errors.length;
    const summary = byId("report-summary");
    summary.hidden = !reportData;
    if (!reportData) return;
    const query = reportSearch.value.trim().toLocaleLowerCase();
    const matches = reportData.books.filter(({title, folder}) =>
        title.toLocaleLowerCase().includes(query) || folder.toLocaleLowerCase().includes(query)
    );
    const {scanned, errors, books} = reportData;
    summary.textContent = translate(
        `Wyniki: ${matches.length} z ${books.length} braków · Sprawdzone OPF: ${scanned} · Błędy odczytu: ${errors.length}`,
        `Showing ${matches.length} of ${books.length} missing · OPFs checked: ${scanned} · Read errors: ${errors.length}`,
    );
    for (const path of errors) {
        const item = document.createElement("li");
        item.textContent = path;
        byId("report-error-paths").append(item);
    }
    for (const [index, book] of matches.entries()) {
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
        const useBook = reportButton("Użyj w formularzu", "Use in form", () => {
            const input = byId("opf-path");
            if (input.disabled) return;
            clearSourceUrl("gr");
            clearSourceUrl("lc");
            input.value = book.folder;
            input.dispatchEvent(new Event("input", {bubbles: true}));
            setSourceBook(book);
            reportSelection = {
                folder: book.folder, root: reportData.library_root, field: reportField.value, scroll: window.scrollY,
            };
            navigate("sources", false);
            byId("gr-url").focus();
        });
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
        item.append(title, folder, actions);
        reportBooks.append(item);
    }
}

reportField.addEventListener("change", () => {
    reportData = undefined;
    renderReport();
});
reportSearch.addEventListener("input", renderReport);
languageSelect.addEventListener("change", renderReport);

const reportSync = byId("report-sync");

async function refreshReport(sync = false, root = "") {
    const controls = [reportField, byId("report-scan"), reportSync, settingsButton, reportSettingsButton];
    for (const control of controls) control.disabled = true;
    byId("report").setAttribute("aria-busy", "true");
    notify(sync
        ? translate("Synchronizuję pliki OPF z bazą Calibre…", "Synchronizing OPF files with Calibre…")
        : translate("Skanuję bibliotekę…", "Scanning library…"));
    try {
        reportData = await calibreRequest(sync ? "report-sync" : "report", {
            field: reportField.value, library_root: root,
        });
        if (!sync) reportSearch.value = "";
        setReportRoot(reportData.library_root);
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


const viewTitles = {
    sources: ["Źródła danych", "Data sources"],
    results: ["Pobrane metadane", "Fetched metadata"],
    "sync-panel": ["Porównanie i zapis", "Compare and save"],
    report: ["Stan biblioteki", "Library report"],
};
const viewButtons = [...document.querySelectorAll("[data-view]")];
let activeView = "sources";
const layoutNames = {workspace: "Workspace", flow: "Focus Flow", studio: "Review Studio"};
const viewDescriptions = {
    sources: ["Wybierz źródła i przygotuj dane książki do edycji.", "Choose sources and prepare book metadata."],
    results: ["Edytuj pobrane wartości lub skopiuj je do Calibre.", "Edit fetched values or copy them to Calibre."],
    "sync-panel": ["Porównaj obecne i proponowane wartości, a następnie wybierz zmiany.", "Compare current and proposed values, then select changes."],
    report: ["Znajdź książki wymagające uzupełnienia i przejdź do ich edycji.", "Find books with missing data and open them for editing."],
};
const layoutButtons = [...document.querySelectorAll("[data-variant-button]")];
const workflowViews = ["sources", "results", "sync-panel"];


function updateViewTitle() {
    byId("page-title").textContent = translate(...viewTitles[activeView]);
    document.querySelector(".nav").setAttribute("aria-label", translate("Nawigacja", "Navigation"));
}

function navigate(view, focusHeading = true) {
    if (byId(view).hidden) return;
    activeView = view;
    for (const button of viewButtons) {
        const selected = button.dataset.view === view;
        byId(button.dataset.view).classList.toggle("view-off", !selected);
        if (selected) button.setAttribute("aria-current", "page");
        else button.removeAttribute("aria-current");
    }
    updateViewTitle();
    refreshContext();
    window.scrollTo(0, 0);
    if (focusHeading) byId(view === "sources" ? "sources-heading" : "page-title").focus({preventScroll: true});
}

function updateWorkflowNavigation() {
    for (const button of viewButtons) {
        button.disabled = byId(button.dataset.view).hidden;
    }
    byId("review-next").hidden = byId("sync-panel").hidden;
    if (byId(activeView).hidden) navigate("sources");
    else refreshContext();
}

for (const button of viewButtons) {
    button.addEventListener("click", () => navigate(button.dataset.view));
}
byId("review-next").addEventListener("click", () => navigate("sync-panel"));
languageSelect.addEventListener("change", updateViewTitle);

document.addEventListener("keydown", (event) => {
    if (event.defaultPrevented || event.repeat || event.isComposing ||
        event.metaKey || !event.ctrlKey || !event.shiftKey || event.altKey || event.getModifierState("AltGraph") ||
        document.querySelector("dialog[open]")) return;

    const view = byId(activeView);
    if (view.hidden || view.getAttribute("aria-busy") === "true") return;
    if (activeView === "report" && byId("opf-path").disabled) return;

    if (!/^Digit[5-9]$/.test(event.code)) return;
    const shortcut = "Control+Shift+" + event.code.slice(-1);
    const button = [...view.querySelectorAll("button[aria-keyshortcuts]")]
        .find((control) => control.getAttribute("aria-keyshortcuts") === shortcut);
    if (!button || button.hidden || button.disabled) return;
    event.preventDefault();
    button.click();
});

const settingsButton = byId("library-settings");
const reportSettingsButton = byId("report-settings");
const settingsDialog = byId("library-dialog");
const settingsInput = byId("library-root");
const settingsSave = byId("library-settings-save");
const settingsCancel = byId("library-settings-cancel");

function setReportRoot(root) {
    byId("report-root").textContent = root;
}

calibreRequest("settings").then(({library_root}) => {
    if (!byId("report-root").textContent) setReportRoot(library_root);
}).catch(() => {});

async function openLibrarySettings() {
    settingsInput.value = byId("report-root").textContent;
    settingsDialog.append(byId("toast"));
    settingsDialog.showModal();
    settingsInput.disabled = settingsSave.disabled = settingsCancel.disabled = true;
    try {
        const {library_root} = await calibreRequest("settings");
        settingsInput.value = library_root;
    } catch (error) {
        notify(translate(error.message, "Could not read the library settings."), 7500);
    } finally {
        settingsInput.disabled = settingsSave.disabled = settingsCancel.disabled = false;
        settingsInput.focus();
        settingsInput.select();
    }
}

settingsButton.addEventListener("click", openLibrarySettings);
reportSettingsButton.addEventListener("click", openLibrarySettings);
settingsCancel.addEventListener("click", () => settingsDialog.close());
settingsDialog.addEventListener("cancel", (event) => {
    if (settingsSave.disabled) event.preventDefault();
});
settingsDialog.addEventListener("close", () => document.body.append(byId("toast")));

byId("library-settings-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    settingsInput.disabled = settingsSave.disabled = settingsCancel.disabled = true;
    try {
        const {library_root} = await calibreRequest("settings", {library_root: settingsInput.value});
        if (library_root !== byId("report-root").textContent) {
            reportData = undefined;
            reportSearch.value = "";
            renderReport();
        }
        setReportRoot(library_root);
        settingsDialog.close();
        notify(translate("Zapisano ścieżkę biblioteki.", "Library folder saved."));
    } catch (error) {
        notify(translate(error.message, "Could not save the library folder. Check the path and try again."), 7500);
    } finally {
        settingsInput.disabled = settingsSave.disabled = settingsCancel.disabled = false;
        if (settingsDialog.open) settingsInput.focus();
    }
});


function refreshContext() {
    const stage = workflowViews.indexOf(activeView);
    const layout = layoutNames[document.body.dataset.variant];
    const loaded = !byId("results").hidden || !byId("sync-panel").hidden;
    const current = calibreRecord?.current;
    const steps = loaded ? (stage === 2 ? 3 : 2) : 0;
    byId("page-eyebrow").textContent = layout.toUpperCase() + " / "
        + (stage < 0 ? translate("BIBLIOTEKA", "LIBRARY") : String(stage + 1).padStart(2, "0"));
    byId("page-desc").textContent = translate(...viewDescriptions[activeView]);
    byId("side-title").textContent = loaded
        ? byId("f-title").value || current?.["Tytuł"] || translate("Wczytane dane", "Loaded data")
        : translate("Brak wczytanej książki", "No book loaded");
    byId("side-sub").textContent = loaded
        ? byId("f-authors").value || current?.["Autorzy"] || ""
        : translate("Zacznij od wybrania źródeł.", "Start by choosing sources.");
    byId("side-progress-fill").value = steps;
    byId("side-progress-text").textContent = translate(`${steps} / 3 etapów`, `${steps} / 3 steps`);
    for (const button of viewButtons) {
        const index = workflowViews.indexOf(button.dataset.view);
        button.dataset.done = String(loaded && index >= 0 && index < stage);
    }
    const art = byId("results").querySelector(".bookicon");
    const cover = calibreRecord?.cover;
    if (cover) {
        const image = art.querySelector("img") || document.createElement("img");
        const src = "data:image/jpeg;base64," + cover;
        if (image.getAttribute("src") !== src) image.src = src;
        if (!image.parentElement) art.replaceChildren(image);
    } else if (art.firstElementChild) {
        art.textContent = "▤";
    }
}

function setLayout(layout) {
    document.body.dataset.variant = Object.hasOwn(layoutNames, layout) ? layout : "workspace";
    for (const button of layoutButtons) {
        button.setAttribute("aria-pressed", String(button.dataset.variantButton === document.body.dataset.variant));
    }
    refreshContext();
}

function renderReviewJumps(container) {
    const buttons = [...container.children].map((group) => {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = group.querySelector("h4").textContent;
        button.addEventListener("click", () => group.scrollIntoView({block: "start"}));
        return button;
    });
    byId("review-jump-list").replaceChildren(...buttons);
}

function updateReviewJumps() {
    const groups = byId("sync-fields").children;
    for (const [index, button] of [...byId("review-jump-list").children].entries()) {
        button.hidden = !groups[index] || groups[index].hidden;
    }
}

function filterMetadata() {
    const query = byId("metadata-search").value.trim().toLocaleLowerCase();
    let count = 0;
    for (const group of byId("fields").querySelectorAll(".group")) {
        let visible = 0;
        for (const row of group.querySelectorAll(".field")) {
            const value = row.querySelector("input, textarea").value;
            row.hidden = !(row.querySelector("label").textContent + " " + value).toLocaleLowerCase().includes(query);
            visible += Number(!row.hidden);
        }
        group.hidden = visible === 0;
        count += visible;
    }
    byId("metadata-empty").hidden = count > 0;
}

for (const button of layoutButtons) {
    button.addEventListener("click", () => setLayout(button.dataset.variantButton));
}
byId("side-settings").addEventListener("click", () => byId("library-settings").click());
byId("side-shortcuts").addEventListener("click", () => byId("shortcut-dialog").showModal());
byId("back-sources").addEventListener("click", () => navigate("sources"));
byId("metadata-search").addEventListener("input", filterMetadata);
byId("copy-all").addEventListener("click", () => copyText([...fields]
    .filter(([, input]) => input.value.trim())
    .map(([label, input]) => label + ": " + input.value).join("\n")));
byId("review-search").addEventListener("input", updateReviewState);
languageSelect.addEventListener("change", () => {
    byId("metadata-search").setAttribute("aria-label", translate("Szukaj pola", "Search fields"));
    byId("review-search").setAttribute("aria-label", translate("Szukaj w porównaniu", "Search comparison"));
    filterMetadata();
    refreshContext();
});
byId("fields").addEventListener("input", () => {
    filterMetadata();
    refreshContext();
});
byId("sync-fields").addEventListener("input", () => {
    filterMetadata();
    refreshContext();
});

const coverDrop = byId("new-cover-button").parentElement;
const coverActions = coverDrop.querySelector(".cover-file-actions");
coverDrop.addEventListener("dragover", (event) => {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    if (!coverFile.disabled) coverActions.classList.add("dragover");
});
coverDrop.addEventListener("dragleave", (event) => {
    if (!coverDrop.contains(event.relatedTarget)) coverActions.classList.remove("dragover");
});
coverDrop.addEventListener("drop", (event) => {
    event.preventDefault();
    coverActions.classList.remove("dragover");
    if (coverFile.disabled || event.dataTransfer.files.length !== 1) return;
    coverFile.files = event.dataTransfer.files;
    coverFile.dispatchEvent(new Event("change"));
});

setLayout(location.hash.slice(1));
