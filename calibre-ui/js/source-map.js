"use strict";

Studio.createSourceMap = function (engine, ui) {
    const {byId, node, translate:t} = ui;
    const panel = byId("source-map");
    const picker = byId("map-field");
    let field = "Uniwersum";
    let rules;

    // Each line represents one location on the edition page, before parsing.
    const pages = {
        lc: [
            ["Adres", "lubimyczytac.pl/ksiazka/12345/diuna", "url"],
            ["Tytuł", "Diuna", "Tytuł"],
            ["Autor", "Frank Herbert", "Autorzy"],
            ["Opis", "Na pustynnej planecie Arrakis…", "Opis"],
            ["Tytuł oryginału", "Dune", "Tytuł oryginału"],
            ["Cykl", "Kroniki Diuny (tom 1)", "Seria", "Numer tomu"],
            ["Seria", "Diuna", "Uniwersum"],
            ["Wydawnictwo", "Rebis", "Wydawca"],
            ["Data wydania", "2021-09-01", "Data wydania"],
            ["Liczba stron", "624 str.", "Liczba stron"],
            ["Język", "polski", "Język"],
            ["ISBN", "978-83-8188-329-0", "isbn"],
        ],
        gr: [
            ["Address", "goodreads.com/book/show/234225.Dune", "goodreads"],
            ["Series", "Dune #1", "Seria", "Numer tomu"],
            ["Title", "Dune", "Tytuł"],
            ["Author", "Frank Herbert", "Autorzy"],
            ["Description", "On the desert planet Arrakis…", "Opis"],
            ["Genres", "Science Fiction · Fantasy", "Tagi"],
            ["Original title", "Dune", "Tytuł oryginału"],
            ["Format", "688 pages, Paperback", "Liczba stron"],
            ["Published", "August 2, 2005 by Ace", "Data wydania", "Wydawca"],
            ["Language", "English", "Język"],
            ["ISBN", "9780441172719", "isbn"],
            ["ASIN", "B00EXAMPLE", "asin"],
        ],
    };

    const editions = {
        lc: {"Tytuł":"Diuna", "Autorzy":"Frank Herbert", "Opis":pages.lc[3][1], "Tytuł oryginału":"Dune",
            "Seria":"Kroniki Diuny", "Numer tomu":"1", "Uniwersum":"Diuna", "Wydawca":"Rebis",
            "Data wydania":"2021-09-01", "Liczba stron":"624", "Język":"Polish", isbn:"9788381883290"},
        gr: {"Tytuł":"Dune", "Autorzy":"Frank Herbert", "Opis":pages.gr[4][1], "Tagi":"science fiction, fantasy",
            "Tytuł oryginału":"Dune", "Seria":"Dune", "Numer tomu":"1", "Liczba stron":"688",
            "Published on":"Aug 2005", "Wydawca":"Ace", "Język":"English", isbn:"9780441172719", asin:"B00EXAMPLE"},
    };
    const standard = {...engine.polish, "Autorzy":"lc", asin:"gr"};
    const names = {lc:"Lubimyczytać", gr:"Goodreads"};
    const notes = {
        "Uniwersum":["W szczegółach LC szukamy „Seria”. Jeśli jej brakuje, sprawdzamy link /seria/. Pole „Cykl” ma inne zastosowanie.",
            "LC uses the Seria detail or a /seria/ link. Cykl is a separate field."],
        "Seria":["Z nazwy cyklu odcinamy końcowe (tom 1) lub #1.", "Remove the trailing (tom 1) or #1 from the series name."],
        "Numer tomu":["Z tego samego wiersza co seria pobieramy tylko numer po „tom” lub #.", "Read the number after tom or # from the series row."],
        "isbn":["Usuwamy separator i sprawdzamy sumę kontrolną. Bez poprawnego, jednoznacznego ISBN pole pozostaje puste.", "Strip separators and verify the checksum. Ambiguous or invalid ISBNs are skipped."],
        "asin":["Przy dwóch wydaniach różne numery ISBN blokują ASIN.", "A mismatch between the two ISBNs blocks ASIN."],
        "Tagi":["Gatunki z Goodreads zapisujemy małymi literami, bez powtórzeń, po przecinku.", "Goodreads genres become lowercase, unique, comma-separated tags."],
        "Wydawca":["Na Goodreads wydawca występuje po słowie „by” w wierszu Published.", "Goodreads lists the publisher after “by” in Published."],
        "Data wydania":["Z Published pobieramy miesiąc i rok wydania. LC może podać pełną datę.", "Published supplies month and year. LC can provide a full date."],
        "goodreads":["Z adresu książki pobieramy numer po /show/.", "Read the numeric ID after /show/."],
        "url":["Do identyfikatorów trafia adres wydania z LC.", "The LC edition URL becomes a Calibre identifier."],
    };

    function draw() {
        const mode = rules[field];
        const order = mode ? mode.split("-").filter(s => names[s]) : [];
        const data = {fields:{editions, Ids:"url:https://" + pages.lc[0][1] + ", goodreads:234225"}};
        engine.resolve(data, rules);
        const identifier = ["url","goodreads","isbn","asin"].includes(field);
        const result = identifier ? data.fields.Ids.split(", ").find(id => id.startsWith(field + ":")) : data.fields[field];
        const target = engine.catalog.find(item => item.key === field);
        const title = t(target.pl,target.en);
        byId("map-output").textContent = !mode ? t("Pole wyłączone","Disabled field") :
            result || t("Brak propozycji","No proposal");
        byId("map-route").textContent = (order.map(s=>names[s]).join(" → ") || "—") + "  →  Calibre · " +
            (identifier ? "Ids / " : "") + title;
        byId("map-note").textContent = notes[field] ? t(...notes[field]) :
            t("Podświetlone miejsca pokazują, gdzie szukamy wartości dla tego pola.", "Highlights show where the parser looks for this value.");
        for (const [source, lines] of Object.entries(pages)) {
            const card = byId("map-" + source);
            const index = order.indexOf(source);
            const lookup = source === "gr" && mode?.endsWith("-title") ? "Tytuł" : field;
            const head = node("div",names[source],"map-head");
            const available = lines.some(line => line.slice(2).includes(lookup));
            const status = !available ? t("Brak pola","Unavailable") : index < 0 ? t("Pominięte","Skipped") :
                index === 0 ? t("1 · Główne","1 · Primary") : t("2 · Zapasowe","2 · Fallback");
            head.append(node("small",status));
            card.replaceChildren(head);
            const book = node("div", "", "map-book");
            const cover = node("div", source === "lc" ? "DIUNA" : "DUNE", "map-cover");
            cover.setAttribute("aria-hidden", "true");
            const header = node("div");
            book.append(cover, header);
            for (const [label, raw, ...keys] of lines) {
                const button = node("button");
                button.type = "button";
                const match = keys.includes(lookup);
                button.setAttribute("aria-pressed",String(match));
                button.classList.toggle("map-used",match && index === 0);
                button.append(node("small",label),node("span",raw));
                button.onclick = () => {
                    field = keys[(keys.indexOf(field)+1) % keys.length];
                    picker.value = field;
                    draw();
                    card.querySelectorAll("button")[lines.findIndex(line => line[0] === label)].focus({preventScroll:true});
                };
                if (keys.includes("url") || keys.includes("goodreads")) {
                    button.classList.add("map-url");
                    card.append(button,book);
                } else if (["Tytuł","Autorzy"].includes(keys[0]) || label === "Series") {
                    if (keys[0] === "Tytuł") button.classList.add("map-title");
                    header.append(button);
                } else {
                    if (keys[0] === "Tytuł oryginału") {
                        card.append(node("div", source === "lc" ? "Szczegóły książki" : "Book details", "map-section"));
                    }
                    card.append(button);
                }
            }
        }
    }

    picker.onchange = () => { field = picker.value; draw(); };
    return {
        update(draft) {
            rules = draft.rules || standard;
            picker.replaceChildren(...engine.catalog.map(item => new Option(t(item.pl,item.en),item.key)));
            picker.value = field;
            draw();
        },
        open(key) {
            panel.open = true;
            picker.value = field = key;
            draw();
            panel.scrollIntoView({block:"start"});
            picker.focus({preventScroll:true});
        }
    };
};
