"use strict";

Studio.bindSave = function (app) {
    const {state} = app;
    const {byId, notify, translate} = app.ui;

    byId("sync-save").addEventListener("click", async () => {
        if (state.saving || !state.calibreRecord) return;
        const {fields, modes, replacements} = app.comparison.selectedChanges();
        const coverOptions = app.covers.saveOptions();
        if (!Object.keys(fields).length && !coverOptions.cover) {
            notify(translate("Zaznacz pole lub potwierdź podmianę okładki.", "Select a field or approve the cover replacement."), 7500);
            return;
        }
        if (!byId("reveal").hidden) {
            byId("reveal").click();
            notify(translate("Odsłonięto wybrane pola. Sprawdź je i ponów zapis.", "Review the revealed fields, then save again."), 7500);
            return;
        }
        for (const key of replacements) {
            if (!confirm(translate("Zastąpić całą zawartość pola ", "Replace the entire field ") + key + "?")) return;
        }
        setSaving(true);
        try {
            const previousPath = state.reviewedPath;
            state.calibreRecord = await app.api.calibreRequest("save", {
                path: previousPath,
                revision: state.calibreRecord.revision,
                fields, modes, ...coverOptions,
            });
            if (state.calibreRecord.folder) {
                state.reviewedPath = app.sources.opfPathInput.value = state.calibreRecord.folder;
                app.sources.rememberSources();
            }
            state.dirty = false;
            state.savedReview = state.calibreRecord.applied.length > 0;
            const sizeNotice = coverOptions.cover ? await app.covers.savedSize(state.calibreRecord.cover) : "";
            app.audit.updateSnapshot(state.calibreRecord, state.reviewedReportSelection, previousPath);
            app.covers.clearReplacement();
            app.comparison.renderCalibreReview(new Set());
            app.navigation.refreshContext();
            const saved = state.savedReview;
            if (saved && app.queue.queueActive() && state.reviewedReportSelection) {
                setTimeout(app.queue.advanceQueue, 0);
            } else if (saved && state.reviewedReportSelection) {
                app.library.returnToReport(state.reviewedReportSelection, state.calibreRecord);
            }
            notify(saved
                ? translate("Zapisano w Calibre.", "Saved to Calibre.") + (sizeNotice || "") +
                  (state.calibreRecord.history_error ? translate(" Nie udało się zapisać historii.", " History unavailable.") : "")
                : translate("Wybrane pola nie wymagały aktualizacji.", "The selected fields did not need updating."));
        } catch (error) {
            notify(error.message, 7500);
        } finally {
            setSaving(false);
        }
    });

    function setSaving(busy) {
        state.saving = busy;
        app.comparison.updateReviewState();
        app.sources.lockInputs(busy);
        app.covers.lockInputs(busy);
    }
};
