"use strict";

Studio.createSettings = function (app) {
    const {state} = app;
    const {byId, languageSelect, notify, translate, updateLanguage} = app.ui;

    const layoutNames = {workspace: "Workspace", flow: "Focus Flow", studio: "Review Studio"};

    let layoutChoice = "auto";

    byId("theme").addEventListener("click", () => {
        const dark = document.documentElement.dataset.theme !== "dark";
        document.documentElement.dataset.theme = dark ? "dark" : "light";
        byId("theme").setAttribute("aria-pressed", String(dark));
    });

    const settingsButton = byId("library-settings");
    const reportSettingsButton = byId("report-settings");
    const settingsDialog = byId("library-dialog");
    const settingsInput = byId("library-root");
    const settingsSave = byId("library-settings-save");
    const settingsCancel = byId("library-settings-cancel");

    app.api.calibreRequest("settings").then(({library_root}) => {
        if (!byId("report-root").textContent) app.library.setReportRoot(library_root);
    }).catch(() => {});

    async function openLibrarySettings() {
        byId("layout").value = layoutChoice || "auto";
        settingsInput.value = byId("report-root").textContent;
        settingsDialog.append(byId("toast"));
        settingsDialog.showModal();
        settingsInput.disabled = settingsSave.disabled = settingsCancel.disabled = true;
        try {
            const {library_root} = await app.api.calibreRequest("settings");
            settingsInput.value = library_root;
        } catch (error) {
            notify(translate(error.message, "Could not read the library settings."), 7500);
        } finally {
            settingsInput.disabled = settingsSave.disabled = settingsCancel.disabled = false;
            settingsInput.focus();
            settingsInput.select();
        }
    }

    settingsButton.addEventListener("click", openLibrarySettings);
    reportSettingsButton.addEventListener("click", openLibrarySettings);
    settingsCancel.addEventListener("click", () => settingsDialog.close());
    settingsDialog.addEventListener("cancel", (event) => {
        if (settingsSave.disabled) event.preventDefault();
    });
    settingsDialog.addEventListener("close", () => document.body.append(byId("toast")));

    byId("library-settings-form").addEventListener("submit", async (event) => {
        event.preventDefault();
        settingsInput.disabled = settingsSave.disabled = settingsCancel.disabled = true;
        try {
            const {library_root} = await app.api.calibreRequest("settings", {library_root: settingsInput.value});
            if (library_root !== byId("report-root").textContent) {
                state.reportData = undefined;
                app.audit.clearAudit();
                app.library.reportSearch.value = "";
                app.library.renderReport();
            }
            app.library.setReportRoot(library_root);
            await saveAppearance(byId("layout").value);
            settingsDialog.close();
            notify(translate("Zapisano ścieżkę biblioteki.", "Library folder saved."));
        } catch (error) {
            notify(translate(error.message, "Could not save the library folder. Check the path and try again."), 7500);
        } finally {
            settingsInput.disabled = settingsSave.disabled = settingsCancel.disabled = false;
            if (settingsDialog.open) settingsInput.focus();
        }
    });

    function setLayout(layout) {
        document.body.dataset.variant = Object.hasOwn(layoutNames, layout) ? layout : "workspace";
        app.navigation.refreshContext();
    }

    function applyAppearance() {
        const mode = layoutChoice;
        setLayout(mode === "auto" ? (innerWidth >= 1390 && state.activeView === "sync-panel" ? "studio" :
            innerWidth < 990 ? "flow" : "workspace") : mode);
    }

    async function saveAppearance(layout = layoutChoice) {
        layoutChoice = layout;
        applyAppearance();
        const appearance = {layout, language: languageSelect.value, theme: document.documentElement.dataset.theme || "light"};
        try {
            await app.api.calibreRequest("preferences", {appearance});
        } catch (error) {
            notify(error.message);
        }
    }

    function limitText() {
        byId("cover-limit").textContent = state.coverLimit
            ? translate("Limit Calibre · ", "Calibre limit · ") + state.coverLimit.join(" × ") + " px"
            : translate("Nie udało się odczytać limitu Calibre.", "Calibre limit unavailable.");
    }

    app.api.calibreRequest("preferences", {}).then(({appearance, limit}) => {
        state.coverLimit = limit;
        layoutChoice = layoutNames[location.hash.slice(1)] ? location.hash.slice(1) : appearance?.layout || "auto";
        if (appearance?.language && languageSelect.value !== appearance.language) {
            languageSelect.value = appearance.language;
            refreshLanguage();
        }
        const dark = appearance?.theme === "dark";
        document.documentElement.dataset.theme = dark ? "dark" : "light";
        byId("theme").setAttribute("aria-pressed", String(dark));
        applyAppearance();
        limitText();
        app.covers.updateQuality();
    }).catch(limitText);

    byId("theme").addEventListener("click", () => saveAppearance());
    window.addEventListener("resize", applyAppearance);

    function refreshLanguage() {
        updateLanguage();
        app.metadata.refreshLanguage();
        app.navigation.updateViewTitle();
        app.comparison.refreshCalibreReview();
        if (state.reportData?.items) app.audit.showAudit();
        else {
            app.library.renderReport();
            if (state.activeView === "covers") app.gallery.renderGallery();
        }
        if (state.activeView === "history") app.history.renderHistory();
    }

    languageSelect.addEventListener("change", () => {
        refreshLanguage();
        saveAppearance();
        limitText();
        app.covers.updateQuality();
    });

    return {
        applyAppearance, settingsButton, reportSettingsButton
    };
};
