"use strict";

Studio.createMetadata = function (app) {
    const {state} = app;
    const {byId, copyField, copyText, localized, node, translate} = app.ui;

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

    const fields = new Map();
    const copyIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>';

    for (const [heading, headingEn, entries] of groups) {
        const group = document.createElement("div");
        group.className = heading === "Opis książki" ? "group full" : "group";
        const title = document.createElement("h3");
        localized.push(() => { title.textContent = translate(heading, headingEn); });
        group.append(title);
        for (const [label, labelEn, key, rows, dataKey = label] of entries) {
            const row = document.createElement("div");
            row.dataset.key = dataKey;
            row.className = rows ? "field long" : "field";
            const caption = document.createElement("label");
            const input = document.createElement(rows ? "textarea" : "input");
            input.id = "f-" + key;
            if (rows) input.rows = rows;
            caption.htmlFor = input.id;
            input.addEventListener("input", () => delete caption.dataset.origin);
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
        updateCoverSearch(state.calibreRecord?.current);
    }
    byId("fields").addEventListener("input", preview);

    function renderMetadataSources() {
        const source = byId("metadata-sources");
        source.hidden = state.fetchedSources.length === 0;
        source.textContent = state.fetchedSources.length
            ? translate("Pobrano z ", "Fetched from ") + state.fetchedSources.join(translate(" i ", " and ")) + "."
            : "";
    }

    function filterMetadata() {
        const query = byId("metadata-search").value.trim().toLocaleLowerCase();
        let count = 0;
        for (const group of byId("fields").querySelectorAll(".group")) {
            let visible = 0;
            for (const row of group.querySelectorAll(".field")) {
                const value = row.querySelector("input, textarea").value;
                row.hidden = !app.profiles.enabled(row.dataset.key) || !(row.querySelector("label").textContent + " " + value).toLocaleLowerCase().includes(query);
                visible += Number(!row.hidden);
            }
            group.hidden = visible === 0;
            count += visible;
        }
        byId("metadata-empty").hidden = count > 0;
    }

    byId("metadata-search").addEventListener("input", filterMetadata);
    byId("copy-all").addEventListener("click", () => copyText([...fields]
        .filter(([key, input]) => app.profiles.enabled(key) && input.value.trim())
        .map(([label, input]) => label + ": " + input.value).join("\n")));

    function refreshLanguage() {
        renderMetadataSources();
        preview();
        byId("metadata-search").setAttribute("aria-label", translate("Szukaj pola", "Search fields"));
        byId("review-search").setAttribute("aria-label", translate("Szukaj w porównaniu", "Search comparison"));
        filterMetadata();
    }

    byId("fields").addEventListener("input", () => {
        filterMetadata();
        app.navigation.refreshContext();
    });
    byId("sync-fields").addEventListener("input", () => {
        filterMetadata();
        app.navigation.refreshContext();
    });

    function renderEditions(data) {
        const fieldsBySource = data.fields.editions || {};
        const warning = byId("edition-warning");
        warning.textContent = data.warning || data.goodreads_error || "";
        warning.hidden = !warning.textContent;
        const list = byId("edition-fields");
        list.replaceChildren();
        byId("editions").hidden = Object.keys(fieldsBySource).length < 2;
        for (const [label, input] of fields) {
            const sources = data.fields.origins?.[label] || [];
            const caption = input.labels[0];
            if (sources.length) caption.dataset.origin = sources.map(s => s === "lc" ? "Lubimyczytać" : "Goodreads").join(" + ");
            else delete caption.dataset.origin;
            if (!app.profiles.enabled(label)) continue;
            const row = node("div");
            row.append(node("strong", label));
            for (const [source, edition] of Object.entries(fieldsBySource)) {
                const value = label === "Ids" ? (edition.isbn ? "isbn:" + edition.isbn : "") :
                    edition[label] || (label === "Data wydania" ? edition["Published on"] : "");
                const button = node("button", "", "quiet");
                button.append(node("small", source === "lc" ? "Lubimyczytać" : "Goodreads"), node("span", value || "—"));
                button.disabled = !value;
                button.onclick = () => {
                    if (state.saving) return;
                    input.value = label === "Ids" ? [value, ...input.value.split(",").filter(v => v.trim() && !/^\s*isbn:/i.test(v))].join(", ") : value;
                    input.dispatchEvent(new Event("input", {bubbles:true}));
                    input.focus();
                };
                row.append(button);
            }
            if (row.querySelector("button:not(:disabled)")) list.append(row);
        }
        if (!list.childElementCount) byId("editions").hidden = true;
    }

    return {
        groups, fields, preview, refreshLanguage, updateCoverSearch, imageSearchUrl, renderMetadataSources, filterMetadata, renderEditions
    };
};
