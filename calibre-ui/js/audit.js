"use strict";

Studio.createAudit = function (app) {
    const {state} = app;
    const {byId, node, translate} = app.ui;

    function showAudit() {
        if (!state.reportData?.items) return;
        const {items, complete, counts, unavailable = []} = state.reportData;
        const dims = byId("dimensions");
        const previous = dims.value;
        const sizes = new Map();
        for (const book of items) {
            if (!book.cover) continue;
            const size = book.cover.slice(0,2).join(" × ");
            sizes.set(size, (sizes.get(size) || 0) + 1);
        }
        dims.length = 1;
        for (const [size,count] of [...sizes].sort((a,b)=>b[1]-a[1])) dims.add(new Option(size+" px ("+count+")",size));
        dims.value = sizes.has(previous) ? previous : "";
        byId("overview").hidden = false;
        const metrics = byId("totals");
        metrics.replaceChildren();
        for (const [text, value, field] of [
            [translate("Książki","Books"),items.length,"all"],
            [translate("Komplet podstawowy","Core complete"),complete,""],
            [translate("Do uzupełnienia","Needs attention"),items.length-complete,"pending"],
            [translate("Okładki < 1000 px","Covers < 1000 px"),counts.cover_low || 0,"cover_low"]]) {
            const tile = node(field ? "button" : "div");
            tile.append(node("strong",value),node("span",text));
            if (field) tile.onclick = () => chooseFilter(field);
            metrics.append(tile);
        }
        const list = byId("breakdown");
        list.replaceChildren();
        const options = [...app.library.reportField.options];
        app.library.setAvailableFields(unavailable);
        for (const [key,count] of Object.entries(counts).sort((a,b) => b[1]-a[1])) {
            const label = options.find(o => o.value === key)?.textContent || key;
            const button = node("button");
            const bar = node("progress");
            bar.max = items.length || 1;
            bar.value = count;
            button.append(node("span",label),node("b",count),bar);
            button.onclick = () => chooseFilter(key);
            list.append(button);
        }
        byId("criteria").textContent = translate(
            "Kopie OPF · Podstawa obejmuje tytuł, autorów, język, wydawcę, datę, opis, numer tomu w serii, plik książki i czytelną okładkę. Duplikaty według ISBN lub tytułu i autorów.",
            "OPF snapshots · Core checks cover title, authors, language, publisher, date, description, series index if applicable, ebook and readable cover. Duplicates by ISBN or title and authors."
        ) + (unavailable.length ? translate(" Niedostępne kolumny — "," Unavailable columns — ") + unavailable.join(", ") : "");
        app.library.selectIssues();
        app.library.renderReport();
        if (state.activeView === "covers") app.gallery.renderGallery();
    }
    function chooseFilter(key) {
        app.library.reportSearch.value = "";
        app.library.chooseFilter(key);
        byId("report-form").scrollIntoView({block:"start"});
    }
    function clearAudit() {
        app.queue.endQueue();
        byId("dimensions").length = 1;
        byId("overview").hidden = byId("report-tools").hidden = true;
        byId("load-more")?.remove();
        app.library.setAvailableFields([]);
        app.gallery.renderGallery();
    }

    function updateSnapshot(record, selection, previousPath) {
        if (!state.reportData?.items) return;
        const previous = (selection?.folder || previousPath).replace(/[\\/]metadata\.opf$/i,"").toLowerCase();
        const book = state.reportData.items.find(b => b.folder.toLowerCase() === previous);
        if (!book) return;
        const current = record.current;
        Object.assign(book,{folder:record.folder || book.folder,title:current["Tytuł"],authors:current["Autorzy"]});
        book.issues = book.issues.filter(k => !record.applied.includes(k));
        if (record.applied.includes("Opis") && current["Opis"].length >= 100) book.issues = book.issues.filter(k=>k!=="short");
        if (record.applied.includes("Ids")) {
            book.isbn = current.Ids.match(/(?:^|,\s*)isbn:([^,]+)/i)?.[1] || "";
            if (book.isbn) book.issues = book.issues.filter(k=>k!=="isbn_missing");
        }
        if (record.applied.includes("cover")) {
            book.issues = book.issues.filter(k=>!k.startsWith("cover_"));
            const image = new Image();
            image.onload = () => {
                book.cover = [image.naturalWidth,image.naturalHeight,Math.round(record.cover.length*.75)];
                if (image.naturalHeight < 1000) book.issues.push("cover_low");
                recount();
            };
            image.src = "data:image/jpeg;base64,"+record.cover;
        }
        recount();
        function recount() {
            book.complete = !book.issues.some(k=>["Tytuł","Autorzy","Opis","Język","Wydawca","Data wydania","Numer tomu","cover_missing","cover_error","ebook_missing"].includes(k));
            if (!state.reportData?.items) return;
            state.reportData.complete = state.reportData.items.filter(b=>b.complete).length;
            state.reportData.counts = {};
            for (const b of state.reportData.items) for (const issue of b.issues) state.reportData.counts[issue] = (state.reportData.counts[issue] || 0)+1;
            showAudit();
        }
    }

    return {
        showAudit, clearAudit, updateSnapshot
    };
};
