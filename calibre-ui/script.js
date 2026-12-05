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
let statusMessage = () => "";
let goodreadsStatus;

function setStatus(message = () => "") {
    statusMessage = message;
    byId("status").textContent = message();
}

function notify(message) {
    const toast = byId("toast");
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 2200);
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

function preview() {
    byId("book-title").textContent = byId("f-title").value || translate("Bez tytułu", "Untitled");
    const date = byId("f-date").value;
    const series = [byId("f-series").value, byId("f-volume").value].filter(Boolean).join(" ");
    byId("book-sub").textContent = [
        byId("f-authors").value, date.match(/\b[0-9]{4}\b/)?.[0], series,
    ].filter(Boolean).join(" · ");
}
byId("fields").addEventListener("input", preview);

const sourceInputs = ["lc-url", "gr-url", "opf-path"].map(byId);
const clearButtons = [...document.querySelectorAll("[data-source]")];
const extractButton = byId("extract");

function lockInputs(locked) {
    for (const control of [...sourceInputs, ...clearButtons, extractButton]) {
        control.disabled = locked;
    }
}

for (const input of sourceInputs) {
    input.addEventListener("input", resetReview);
}
for (const button of clearButtons) {
    button.addEventListener("click", () => {
        byId(button.dataset.source + "-url").value = "";
        resetReview();
    });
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
    setStatus(statusMessage);
    renderGoodreadsStatus();
    byId("toast").classList.remove("show");
    preview();
}
languageSelect.addEventListener("change", updateLanguage);
updateLanguage();

function renderGoodreadsStatus() {
    const status = byId("gr-status");
    status.hidden = !goodreadsStatus;
    status.textContent = goodreadsStatus ? goodreadsStatus() : "";
}

function setGoodreadsStatus(data) {
    if (!data.goodreads_error) return;
    const retryAt = data.goodreads_retry_after
        ? new Date(Date.now() + data.goodreads_retry_after * 1000) : null;
    goodreadsStatus = () => {
        const message = translate(data.goodreads_error, "Goodreads metadata could not be loaded.");
        if (!retryAt) return message;
        const time = retryAt.toLocaleTimeString(translate("pl-PL", "en"));
        return message + " " + translate("Ponów po " + time + ".", "Try again after " + time + ".");
    };
    renderGoodreadsStatus();
}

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
    if (!sourceInputs.every((input) => input.reportValidity())) return;
    resetReview();
    lockInputs(true);
    const path = byId("opf-path").value.trim();
    setStatus(() => path
        ? translate("Pobieram strony i wczytuję dane Calibre…", "Downloading pages and loading Calibre metadata…")
        : translate("Pobieram strony…", "Downloading pages…"));
    try {
        const payload = {
            "lc-url": byId("lc-url").value,
            "gr-url": byId("gr-url").value,
            path,
            browser_pages: await readBrowserPages(),
        };
        const response = await fetch("/api/extract", {
            method: "POST",
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify(payload),
        });
        const data = await response.json();
        setGoodreadsStatus(data);
        if (!response.ok) {
            if (data.goodreads_error) {
                setStatus(() => translate("Możesz też podać link do Lubimyczytać.",
                    "You can also provide a Lubimyczytać link."));
                return;
            }
            const messages = {
                "Wklej adres strony książki z Lubimyczytać.": "Paste a Lubimyczytać book URL.",
                "Wklej adres strony książki z Goodreads.": "Paste a Goodreads book URL.",
                "Dane muszą mieć od 1 bajtu do 32 MiB.": "The input must be between 1 byte and 32 MiB.",
            };
            setStatus(() => translate(data.error || "Nie udało się odczytać metadanych.",
                messages[data.error] || data.error || "Could not extract metadata."));
            return;
        }
        for (const [label, input] of fields) {
            input.value = data.fields[label] || "";
        }
        byId("f-date").value = data.fields["Data wydania"] || data.fields["Published on"] || "";
        for (const prefix of ["lc", "gr"]) {
            const link = byId(prefix + "-images");
            const title = data.fields.source_titles?.[prefix];
            link.hidden = !title;
            if (title) {
                link.href = "https://www.google.com/search?" +
                    new URLSearchParams({tbm: "isch", q: title + (prefix === "lc" ? " okładka książki" : " book cover")});
            }
        }
        preview();
        byId("results").hidden = false;
        calibreRecord = data.record;
        if (calibreRecord) {
            reviewedPath = path;
            byId("sync-panel").hidden = false;
            renderCalibreReview();
        }
        const source = payload["lc-url"].trim() ? "Lubimyczytać" : "Goodreads";
        setStatus(() => {
            const isbnWarning = data.warning
                ? translate(data.warning, source + ": no unambiguous valid ISBN found.") : "";
            const browserSources = data.browser_sources?.map((key) => key === "gr" ? "Goodreads" : "Lubimyczytać");
            const browserStatus = browserSources?.length ? translate("Wczytano z otwartych kart: ",
                "Loaded from open tabs: ") + browserSources.join(", ") + "." : "";
            return [browserStatus, isbnWarning].filter(Boolean).join(" ")
                || translate("Metadane gotowe do sprawdzenia.", "Metadata ready for review.");
        });
    } catch {
        setStatus(() => translate("Nie udało się połączyć z aplikacją. Sprawdź, czy main.py działa.",
            "Could not connect to the app. Check that main.py is running."));
    } finally {
        lockInputs(false);
    }
});

let calibreRecord;
let reviewedPath;
let replacementCover = "";
let saving = false;
const coverFile = byId("cover-file");

function showCover(id, base64) {
    const image = byId(id);
    const button = byId(id + "-button");
    const size = byId(id + "-size");
    const source = base64 ? "data:image/jpeg;base64," + base64 : "";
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
    byId("cover-status").textContent = "";
}

coverFile.addEventListener("change", () => {
    const file = coverFile.files[0];
    const status = byId("cover-status");
    replacementCover = "";
    byId("cover-pick").checked = false;
    byId("cover-pick").disabled = true;
    updateReviewState();
    showCover("new-cover", "");
    status.textContent = "";
    if (!file) return;
    if (!/\.jpe?g$/i.test(file.name) || file.size > 10 * 1024 * 1024) {
        clearReplacement();
        status.textContent = translate("Wybierz JPG o rozmiarze do 10 MiB.", "Choose a JPG up to 10 MiB.");
        return;
    }
    const reader = new FileReader();
    reader.addEventListener("load", () => {
        if (coverFile.files[0] !== file) return;
        const data = reader.result.split(",", 2)[1] || "";
        if (!data.startsWith("/9j/")) {
            clearReplacement();
            status.textContent = translate("Plik nie jest obrazem JPG.", "This file is not a JPG image.");
            return;
        }
        replacementCover = data;
        showCover("new-cover", replacementCover);
        updateReviewState();
    });
    reader.addEventListener("error", () => {
        if (coverFile.files[0] === file) {
            clearReplacement();
            status.textContent = translate("Nie udało się odczytać pliku JPG.", "Could not read the JPG file.");
        }
    });
    reader.readAsDataURL(file);
});
const reviewFields = new Map();

async function calibreRequest(action, data) {
    const response = await fetch("/api/calibre/" + action, {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify(data),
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

function renderCalibreReview() {
    const container = byId("sync-fields");
    container.replaceChildren();
    reviewFields.clear();
    const current = calibreRecord.current;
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
            const caption = document.createElement("label");
            caption.htmlFor = pick.id;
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
            choiceText.append(caption, badge);
            choice.append(pick, choiceText);
            row.append(choice, before, after);
            section.append(row);
            reviewFields.set(dataKey, {pick, edit, row, badge, current: current[dataKey]});
        }
    }
    byId("sync-review").hidden = false;
    updateReviewState();
}

function refreshCalibreReview() {
    if (!calibreRecord) return;
    const selected = new Set([...reviewFields].filter(([, row]) => row.pick.checked).map(([key]) => key));
    renderCalibreReview();
    for (const key of selected) {
        const field = reviewFields.get(key);
        if (field && !field.pick.disabled) field.pick.checked = true;
    }
    updateReviewState();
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
    const after = field.edit.value.trim();
    return !after ? "empty" : before === after ? "same" : !before ? "missing" : "changed";
}
function updateReviewState() {
    const labels = {empty: ["Brak propozycji", "No proposal"], same: ["Bez zmian", "Unchanged"], missing: ["Do uzupełnienia", "Missing value"], changed: ["Różnica", "Changed"]};
    let available = 0, selected = 0;
    for (const field of reviewFields.values()) {
        const state = fieldState(field);
        const eligible = state === "missing" || state === "changed";
        if (!eligible) field.pick.checked = false;
        field.pick.disabled = saving || !eligible;
        field.edit.disabled = saving;
        field.row.dataset.state = state;
        field.row.classList.toggle("selected", field.pick.checked);
        field.badge.textContent = translate(...labels[state]);
        field.row.hidden = byId("sync-filter").checked && !eligible && document.activeElement !== field.edit;
        available += Number(eligible);
        selected += Number(field.pick.checked);
    }
    for (const group of byId("sync-fields").querySelectorAll(".sync-group")) {
        group.hidden = ![...group.querySelectorAll(".sync-row")].some(row => !row.hidden);
    }
    byId("sync-empty").hidden = !byId("sync-filter").checked || available > 0;
    const coverPick = byId("cover-pick");
    if (!replacementCover) coverPick.checked = false;
    coverPick.disabled = saving || !replacementCover;
    byId("sync-count").textContent = translate(`Pola z różnicami: ${available} z ${reviewFields.size}`, `Fields with changes: ${available} of ${reviewFields.size}`);
    byId("sync-summary").textContent = translate(`Wybrano: ${selected} pól${coverPick.checked ? " + okładka" : ""}`, `Selected: ${selected} fields${coverPick.checked ? " + cover" : ""}`);
    byId("sync-save").disabled = saving || (!selected && !coverPick.checked);
    for (const id of ["sync-select-all", "sync-select-missing", "sync-clear", "sync-filter"]) byId(id).disabled = saving;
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
byId("sync-filter").addEventListener("change", updateReviewState);
byId("cover-pick").addEventListener("change", updateReviewState);
byId("sync-fields").addEventListener("focusout", () => setTimeout(updateReviewState, 0));
function resetReview() {
    calibreRecord = undefined;
    reviewedPath = undefined;
    reviewFields.clear();
    byId("sync-fields").replaceChildren();
    goodreadsStatus = undefined;
    renderGoodreadsStatus();
    byId("sync-filter").checked = false;
    clearReplacement();
    byId("sync-panel").hidden = true;
    byId("sync-review").hidden = true;
    byId("results").hidden = true;
    byId("sync-status").textContent = "";
    byId("lc-images").hidden = true;
    byId("gr-images").hidden = true;
    setStatus();
}

byId("sync-save").addEventListener("click", async () => {
    if (saving || !calibreRecord) return;
    const status = byId("sync-status");
    const chosen = Object.fromEntries([...reviewFields]
        .filter(([, row]) => row.pick.checked && ["missing", "changed"].includes(fieldState(row)))
        .map(([key, row]) => [key, row.edit.value]));
    const chosenCover = byId("cover-pick").checked ? replacementCover : "";
    if (!Object.keys(chosen).length && !chosenCover) {
        status.textContent = translate("Zaznacz pole lub potwierdź podmianę okładki.", "Select a field or approve the cover replacement.");
        return;
    }
    saving = true;
    updateReviewState();
    lockInputs(true);
    coverFile.disabled = true;
    try {
        calibreRecord = await calibreRequest("save", {path: reviewedPath, revision: calibreRecord.revision, fields: chosen, cover: chosenCover});
        clearReplacement();
        renderCalibreReview();
        status.textContent = calibreRecord.applied.length
            ? translate("Zapisano metadane w Calibre.", "Metadata saved to Calibre.")
            : translate("Wybrane pola nie wymagały aktualizacji.", "The selected fields did not need updating.");
    } catch (error) {
        status.textContent = error.message;
    } finally {
        saving = false;
        updateReviewState();
        lockInputs(false);
        coverFile.disabled = false;
    }
});


updateReviewState();
