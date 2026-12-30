"use strict";

Studio.profileRules = function (groups) {
    const ids = ["isbn", "url", "goodreads", "asin"];
    const choices = {
        lc: "Lubimyczytać", gr: "Goodreads",
        "lc-gr": "Lubimyczytać → Goodreads", "gr-lc": "Goodreads → Lubimyczytać",
        "gr-title": "Goodreads · tytuł", "lc-gr-title": "Lubimyczytać → Goodreads · tytuł",
    };
    const catalog = groups.flatMap(([, , entries]) => entries.map(([pl, en, , , key = pl]) =>
        ({key, pl, en}))).filter(field => field.key !== "Ids");
    for (const [key, name] of ids.map((key,i) => [key, ["ISBN","URL Lubimyczytać","ID Goodreads","ASIN"][i]])) {
        catalog.push({key, pl:name, en:name});
    }
    for (const field of catalog) {
        field.options = ["Uniwersum","url"].includes(field.key) ? ["lc"] :
            ["Tagi","goodreads","asin"].includes(field.key) ? ["gr"] : ["lc","gr","lc-gr","gr-lc"];
        if (field.key === "Tytuł oryginału") field.options.push("gr-title","lc-gr-title");
    }

    const polish = Object.fromEntries(catalog.filter(f => f.key !== "asin").map(f =>
        [f.key, ["Opis","Tytuł oryginału","Autorzy"].includes(f.key) ? "lc-gr" : f.options[0]]));
    const english = Object.fromEntries(catalog.filter(f => f.options.includes("gr")).map(f => [f.key,"gr"]));

    function enabled(rules, key) {
        return !rules || (key === "Ids" ? ids.some(id => rules[id]) : Boolean(rules[key]));
    }

    function value(edition, key, mode, source) {
        if (!edition) return "";
        if (source === "gr" && mode?.endsWith("-title")) return edition["Tytuł"];
        return edition[key] || (key === "Data wydania" ? edition["Published on"] : "") || "";
    }

    function resolve(data, rules) {
        if (!rules || !data.fields.editions) return;
        const {editions, source_titles, conflicts, Ids = ""} = data.fields;
        const fields = {source_titles, conflicts, editions:{}, origins:{}};
        const idOrigins = new Set();
        const identifiers = [];
        for (const source of Object.keys(editions)) fields.editions[source] = {};
        for (const {key} of catalog) {
            const mode = rules[key];
            if (!mode) continue;
            let selected = "", origin = "";
            for (const source of mode.split("-").filter(s => editions[s])) {
                const candidate = value(editions[source], key, mode, source);
                fields.editions[source][key] = candidate;
                if (!selected && candidate.trim()) {
                    selected = candidate;
                    origin = source;
                }
            }
            if (!ids.includes(key)) {
                fields[key] = selected;
                if (origin) fields.origins[key] = [origin];
                continue;
            }
            const before = identifiers.length;
            if (key === "isbn" && selected) identifiers.push("isbn:" + selected);
            else if (key === "asin" && selected && (!editions.lc || editions.lc.isbn === editions.gr.isbn && editions.lc.isbn)) {
                identifiers.push("asin:" + selected);
            } else if (key === "url" || key === "goodreads") {
                const item = Ids.split(", ").find(id => id.startsWith(key + ":"));
                if (item) identifiers.push(item);
            }
            if (identifiers.length > before) idOrigins.add(origin || mode);
        }
        fields.origins.Ids = [...idOrigins];
        fields.Ids = identifiers.join(", ");
        data.fields = fields;
        // The default ISBN warning describes the original edition choice.
        data.warning = (data.warning || "").replace(/(Lubimyczytać|Goodreads) — brak jednoznacznego, poprawnego ISBN\.$/, "").trim();
        if (rules.isbn && !identifiers.some(id => id.startsWith("isbn:"))) {
            data.warning = [data.warning, "Brak poprawnego ISBN w źródłach wybranych dla tego pola."].filter(Boolean).join(" ");
        }
    }

    return {catalog, choices, polish, english, enabled, resolve};
};
