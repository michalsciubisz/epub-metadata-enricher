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
const counts = [];
let toastTimer;
let statusMessage = () => "";

function setStatus(message) {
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

for (const prefix of ["lc", "gr"]) {
    const html = byId(prefix + "-html");
    const count = () => {
        const length = html.value.length;
        const unit = length === 1 ? "znak"
            : length % 10 >= 2 && length % 10 <= 4 && !(length % 100 >= 12 && length % 100 <= 14)
                ? "znaki" : "znaków";
        byId(prefix + "-count").textContent = length.toLocaleString(translate("pl-PL", "en"))
            + " " + translate(unit, length === 1 ? "character" : "characters");
    };
    html.addEventListener("input", count);
    document.querySelector('[data-source="' + prefix + '"]').addEventListener("click", () => {
        html.value = "";
        byId(prefix + "-url").value = "";
        byId(prefix + "-images").hidden = true;
        count();
    });
    counts.push(count);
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
    counts.forEach((count) => count());
    setStatus(statusMessage);
    byId("toast").classList.remove("show");
    preview();
}
languageSelect.addEventListener("change", updateLanguage);
updateLanguage();

byId("extract").addEventListener("click", async () => {
    const button = byId("extract");
    button.disabled = true;
    setStatus(() => translate("Analizuję HTML…", "Analyzing HTML…"));
    try {
        const keys = ["lc-url", "lc-html", "gr-url", "gr-html"];
        const payload = Object.fromEntries(keys.map((key) => [key, byId(key).value]));
        const response = await fetch("/api/extract", {
            method: "POST",
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify(payload),
        });
        const data = await response.json();
        if (!response.ok) {
            const messages = {
                "Wklej adres strony książki z Lubimyczytać.": "Paste a Lubimyczytać book URL.",
                "Wklej adres strony książki z Goodreads.": "Paste a Goodreads book URL.",
                "Wklej co najmniej jeden adres lub fragment HTML.": "Paste at least one URL or HTML snippet.",
                "Dane muszą mieć od 1 bajtu do 32 MiB.": "The input must be between 1 byte and 32 MiB.",
            };
            setStatus(() => translate(data.error || "Nie udało się odczytać metadanych.",
                messages[data.error] || "Could not extract metadata."));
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
        byId("results").hidden = false; refreshCalibreReview();
        const source = payload["lc-url"].trim() || payload["lc-html"].trim() ? "Lubimyczytać" : "Goodreads";
        setStatus(() => data.warning
            ? translate(data.warning, source + ": no unambiguous valid ISBN found.")
            : translate("Metadane gotowe do sprawdzenia.", "Metadata ready for review."));
    } catch {
        setStatus(() => translate("Nie udało się połączyć z aplikacją. Sprawdź, czy main.py działa.",
            "Could not connect to the app. Check that main.py is running."));
    } finally {
        button.disabled = false;
    }
});



let calibreRecord;
let reviewedPath;
let replacementCover = "";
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
    showCover("new-cover", "");
    byId("cover-status").textContent = "";
}

coverFile.addEventListener("change", () => {
    const file = coverFile.files[0];
    const status = byId("cover-status");
    replacementCover = "";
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
    for (const [, , entries] of groups) {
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
            edit.addEventListener("input", () => { proposal.value = edit.value; preview(); });
            after.append(afterLabel, edit);
            const choice = document.createElement("div");
            choice.className = "sync-choice";
            choice.append(pick, caption);
            row.append(choice, before, after);
            container.append(row);
            reviewFields.set(dataKey, {pick, edit});
        }
    }
    byId("sync-review").hidden = false;
}

function refreshCalibreReview() {
    if (!calibreRecord) return;
    const selected = new Set([...reviewFields].filter(([, row]) => row.pick.checked).map(([key]) => key));
    renderCalibreReview();
    for (const key of selected) reviewFields.get(key).pick.checked = true;
}

byId("language").addEventListener("change", refreshCalibreReview);
byId("fields").addEventListener("input", (event) => {
    for (const [key, row] of reviewFields) {
        if (fields.get(key) === event.target) row.edit.value = event.target.value;
    }
});
byId("opf-path").addEventListener("input", () => {
    calibreRecord = undefined;
    clearReplacement();
    byId("sync-review").hidden = true;
});

byId("sync-load").addEventListener("click", async () => {
    const button = byId("sync-load");
    const status = byId("sync-status");
    const path = byId("opf-path").value;
    button.disabled = true;
    byId("sync-review").hidden = true;
    calibreRecord = undefined;
    status.textContent = translate("Wczytywanie danych…", "Loading metadata…");
    try {
        const record = await calibreRequest("read", {path});
        if (path !== byId("opf-path").value) return;
        calibreRecord = record;
        reviewedPath = path;
        renderCalibreReview();
        status.textContent = translate("Zaznacz pola do aktualizacji.", "Select the fields to update.");
    } catch (error) {
        status.textContent = error.message;
    } finally {
        button.disabled = false;
    }
});

byId("sync-save").addEventListener("click", async () => {
    const button = byId("sync-save");
    const status = byId("sync-status");
    const chosen = Object.fromEntries([...reviewFields]
        .filter(([, row]) => row.pick.checked && row.edit.value.trim())
        .map(([key, row]) => [key, row.edit.value]));
    if (coverFile.files.length && !replacementCover) {
        status.textContent = translate("Poczekaj na wczytanie JPG.", "Wait for the JPG to load.");
        return;
    }
    if (!Object.keys(chosen).length && !replacementCover) {
        status.textContent = translate("Zaznacz uzupełnione pole lub wybierz okładkę JPG.", "Select a populated field or choose a JPG cover.");
        return;
    }
    button.disabled = true;
    byId("sync-load").disabled = true;
    byId("opf-path").disabled = true;
    coverFile.disabled = true;
    try {
        calibreRecord = await calibreRequest("save", {path: reviewedPath, revision: calibreRecord.revision, fields: chosen, cover: replacementCover});
        clearReplacement();
        renderCalibreReview();
        status.textContent = calibreRecord.applied.length
            ? translate("Zapisano metadane w Calibre.", "Metadata saved to Calibre.")
            : translate("Wybrane pola nie wymagały aktualizacji.", "The selected fields did not need updating.");
    } catch (error) {
        status.textContent = error.message;
    } finally {
        button.disabled = false;
        byId("sync-load").disabled = false;
        byId("opf-path").disabled = false;
        coverFile.disabled = false;
    }
});

