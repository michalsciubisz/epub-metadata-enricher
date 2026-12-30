"use strict";

Studio.createHistory = function (app) {
    const {state} = app;
    const {byId, node, notify, reportButton, translate} = app.ui;

    async function renderHistory() {
        const list = byId("changes");
        list.replaceChildren();
        try {
            const {changes} = await app.api.calibreRequest("history",{});
            if (!changes.length) list.append(node("p",translate("Historia pojawi się po pierwszym zapisie.","Save changes to start a history.")));
            for (const entry of changes) {
                const row = node("details");
                row.append(node("summary",entry.title+" · "+entry.time.replace("T"," ")));
                for (const key of entry.applied) row.append(node("p",key === "cover" ? translate("Wymieniono okładkę","Cover changed") :
                    key+" · "+(entry.old[key] || "—")+" → "+entry.new[key]));
                row.append(node("small",entry.folder), reportButton("Sprawdź poprzednie wartości →","Review previous values →",()=>reviewPrevious(entry)));
                list.append(row);
            }
        } catch (error) { notify(error.message); }
    }

    async function reviewPrevious(entry) {
        if (app.sources.opfPathInput.disabled || !app.sources.allowReset()) return;
        app.sources.lockInputs(true);
        try {
            const record = await app.api.calibreRequest("read",{path:entry.folder});
            if (!entry.uuid || entry.uuid !== record.uuid) throw Error(translate("Inna książka w tym folderze.","Book identity changed."));
            const {cover} = entry.applied.includes("cover") ? await app.api.calibreRequest("history",{key:entry.key}) : {};
            state.dirty = false;
            app.comparison.resetReview();
            app.sources.sourceInputs.forEach(input=>input.value="");
            state.reviewedPath = app.sources.opfPathInput.value = entry.folder;
            app.sources.rememberSources();
            for (const [k,input] of app.metadata.fields) input.value = app.profiles.enabled(k) ? entry.old[k] || "" : "";
            state.calibreRecord = record;
            byId("sync-panel").hidden = false;
            app.comparison.renderCalibreReview(new Set());
            app.navigation.updateWorkflowNavigation();
            app.navigation.navigate("sync-panel");
            if (cover) {
                const bytes = Uint8Array.from(atob(cover), c => c.charCodeAt(0));
                app.covers.proposeCover(new File([bytes], "previous.jpg", {type: "image/jpeg"}));
            }
            notify(translate("Sprawdź i zaznacz wartości do przywrócenia. Puste pola pozostaną bez zmian.","Select previous values to restore. Empty fields will be preserved."),7500);
        } catch (error) { notify(error.message); }
        finally { app.sources.lockInputs(false); }
    }

    return {
        renderHistory
    };
};
