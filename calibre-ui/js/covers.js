"use strict";

Studio.createCovers = function (app) {
    const {state} = app;
    const {byId, node, notify, translate} = app.ui;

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
        byId("archive").checked = false;
        byId("keep-size").checked = true;
        coverFile.value = "";
        state.replacementCover = "";
        byId("cover-pick").checked = false;
        byId("cover-pick").disabled = true;
        app.comparison.updateReviewState();
        showCover("new-cover", "");
        updateQuality();
    }

    coverFile.addEventListener("change", () => {
        const file = coverFile.files[0];
        state.replacementCover = "";
        byId("cover-pick").checked = false;
        byId("cover-pick").disabled = true;
        app.comparison.updateReviewState();
        showCover("new-cover", "");
        updateQuality();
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
            const image = byId("new-cover");
            if (image.naturalWidth * image.naturalHeight > 40000000) {
                clearReplacement();
                notify(translate("Obraz przekracza 40 megapikseli.", "Image exceeds 40 megapixels."));
                return;
            }
            state.replacementCover = data;
            state.dirty = true;
            state.savedReview = false;
            updateQuality();
            app.comparison.updateReviewState();
        });
        reader.addEventListener("error", () => {
            if (coverFile.files[0] === file) {
                clearReplacement();
                notify(translate("Nie udało się odczytać pliku okładki.", "Could not read the cover file."), 7500);
            }
        });
        reader.readAsDataURL(file);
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

    function updateQuality() {
        const before = byId("current-cover");
        const after = byId("new-cover");
        const size = (image, bytes, type) => image.naturalWidth ?
            [type, (bytes / 1024).toFixed(0) + " KiB", (image.naturalWidth * image.naturalHeight / 1e6).toFixed(2) + " MP"].join(" · ") : "";
        const file = coverFile.files[0];
        byId("current-info").textContent = state.calibreRecord?.cover ? size(before, state.calibreRecord.cover.length * .75, "JPG") : "";
        byId("new-info").textContent = file && state.replacementCover ? size(after, file.size, state.replacementCover.startsWith("/9j/") ? "JPG" : "WebP → JPG") : "";
        byId("size-choice").hidden = byId("original-choice").hidden = !state.replacementCover;
        byId("compare-covers").hidden = !state.replacementCover || !before.naturalWidth || !state.calibreRecord?.cover;
        const notices = [];
        if (state.replacementCover && after.naturalWidth) {
            const w = after.naturalWidth, h = after.naturalHeight;
            const preserve = byId("keep-size").checked;
            const scale = !preserve && state.coverLimit ? Math.min(1, state.coverLimit[0]/w, state.coverLimit[1]/h) : 1;
            if (preserve && state.coverLimit && (w > state.coverLimit[0] || h > state.coverLimit[1])) {
                notices.push(translate("Pełne wymiary tylko dla tej książki. Limit Calibre pozostaje bez zmian.", "Original dimensions for this book only. Calibre preferences stay unchanged."));
            }
            if (!preserve && !state.coverLimit) notices.push(translate("Nieznany limit Calibre.", "Calibre limit unknown."));
            if (scale < 1) notices.push(translate("Po zmniejszeniu w Calibre ok. ", "Estimated size in Calibre ") +
                Math.floor(w * scale) + " × " + Math.floor(h * scale) + " px.");
            if (before.naturalWidth * before.naturalHeight > w * h * scale * scale)
                notices.push(translate("Nowa okładka będzie miała mniej pikseli.", "The replacement will have fewer pixels."));
        }
        byId("quality").textContent = notices.join(" ");
        byId("quality").hidden = !notices.length;
    }
    async function savedSize(data) {
        const image = new Image();
        image.src = "data:image/jpeg;base64," + data;
        try {
            await image.decode();
            return " JPG · " + image.naturalWidth + " × " + image.naturalHeight + " px";
        } catch { return translate(" Nie udało się odczytać wymiarów.", " Could not verify dimensions."); }
    }
    byId("current-cover").addEventListener("load", updateQuality);
    byId("keep-size").onchange = updateQuality;
    const panes = [...document.querySelectorAll(".pair-grid > div")];
    byId("compare-covers").onclick = () => {
        panes.forEach((pane,i) => {
            pane.firstElementChild.src = byId(i ? "new-cover" : "current-cover").src;
            pane.scrollTo(0,0);
        });
        byId("pair").showModal();
    };
    for (const pane of panes) {
        pane.onscroll = () => {
            const other = panes.find(p => p !== pane);
            if (!pane.matches(":hover, :focus-within")) return;
            for (const [offset, extent, client] of [["scrollLeft","scrollWidth","clientWidth"],["scrollTop","scrollHeight","clientHeight"]])
                other[offset] = pane[offset] * (other[extent]-other[client]) / Math.max(1,pane[extent]-pane[client]);
        };
    }
    document.addEventListener("paste", event => {
        if (state.activeView !== "sync-panel" || state.saving || document.querySelector("dialog[open]")) return;
        const file = event.clipboardData.files[0];
        if (!file || !/^image\/(jpeg|webp|png)$/.test(file.type)) return;
        event.preventDefault();
        const path = state.reviewedPath;
        function put(image) {
            if (path !== state.reviewedPath || state.saving || !image) return;
            proposeCover(image);
        }
        if (file.type !== "image/png") return put(file);
        createImageBitmap(file).then(bitmap => {
            const canvas = node("canvas");
            canvas.width = bitmap.width;
            canvas.height = bitmap.height;
            const ctx = canvas.getContext("2d");
            ctx.fillStyle = "white";
            ctx.fillRect(0,0,canvas.width,canvas.height);
            ctx.drawImage(bitmap,0,0);
            bitmap.close();
            canvas.toBlob(blob => put(blob && new File([blob],"clipboard.jpg",{type:"image/jpeg"})), "image/jpeg", .95);
        }).catch(() => notify(translate("Błąd obrazu.", "Image error.")));
    });

    function proposeCover(file) {
        const transfer = new DataTransfer();
        transfer.items.add(file);
        coverFile.files = transfer.files;
        coverFile.dispatchEvent(new Event("change"));
    }

    function lockInputs(busy) {
        coverFile.disabled = byId("keep-size").disabled = byId("archive").disabled = busy;
    }

    function saveOptions() {
        return {
            cover: byId("cover-pick").checked ? state.replacementCover : "",
            keep_size: byId("keep-size").checked,
            archive: byId("archive").checked,
        };
    }

    return {
        proposeCover, lockInputs, saveOptions, showCover, clearReplacement, updateQuality, savedSize
    };
};
