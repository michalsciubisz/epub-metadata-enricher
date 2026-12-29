"use strict";

Studio.createGallery = function (app) {
    const {state} = app;
    const {byId, node, reportButton, translate} = app.ui;

    let galleryPage = 0;
    let galleryVersion = 0;

    byId("cover-scan").onclick = () => app.library.refreshReport();
    for (const id of ["cover-filter","cover-search","dimensions"]) byId(id).oninput = () => {galleryPage=0; renderGallery();};
    byId("gallery-next").onclick = () => { galleryPage++; renderGallery(); window.scrollTo(0,0); };
    byId("gallery-prev").onclick = () => { galleryPage--; renderGallery(); window.scrollTo(0,0); };
    async function renderGallery() {
        const version = ++galleryVersion;
        const gallery = byId("gallery");
        for (const image of gallery.querySelectorAll("img")) URL.revokeObjectURL(image.src);
        gallery.replaceChildren();
        const filter = byId("cover-filter").value;
        const query = byId("cover-search").value.toLocaleLowerCase().trim();
        const dimension = byId("dimensions").value;
        const items = (state.reportData?.items || []).filter(book =>
            (!dimension || book.cover?.slice(0,2).join(" × ") === dimension) && (!filter || book.issues.includes(filter)) &&
            (book.title+" "+book.authors).toLocaleLowerCase().includes(query));
        const pageSize = 24;
        galleryPage = Math.max(0,Math.min(galleryPage,Math.ceil(items.length/pageSize)-1));
        byId("gallery-summary").textContent = !state.reportData ? translate("Uruchom skanowanie, aby zobaczyć okładki.","Scan to view covers.") :
            translate("Wyniki · ","Results · ") + items.length + (items.length ? translate(" · Strona "," · Page ") + (galleryPage+1) + " / " + Math.ceil(items.length/pageSize) : "");
        byId("gallery-prev").disabled = !galleryPage;
        byId("gallery-next").disabled = (galleryPage+1)*pageSize >= items.length;
        const tasks = [];
        for (const book of items.slice(galleryPage*pageSize,(galleryPage+1)*pageSize)) {
            const card = node("article");
            const art = node("div",book.cover ? "…" : "—","thumb");
            card.append(art,node("strong",book.title),node("small",book.authors),
                node("small",book.cover ? book.cover.slice(0,2).join(" × ") + " px" : translate("Brak podglądu","No preview")),
                reportButton("Porównaj →","Review →",()=>app.sources.openBook(book,true)));
            gallery.append(card);
            if (book.cover) tasks.push(async () => {
                try {
                    const blob = await app.api.thumbnail(book.folder);
                    if (version !== galleryVersion) return;
                    const image = node("img");
                    image.alt = book.title;
                    image.src = URL.createObjectURL(blob);
                    art.replaceChildren(image);
                } catch { art.textContent = "—"; }
            });
        }
        for (let i=0;i<4;i++) (async()=>{while(tasks.length && version===galleryVersion) await tasks.shift()();})();
    }

    return {
        renderGallery
    };
};
