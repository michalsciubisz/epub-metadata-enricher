"use strict";

// Keep the active session private. Factories register listeners, then startup renders the view.
(() => {
    const app = {
        state: Studio.createSession(),
        ui: Studio.createUi(),
    };
    app.api = Studio.createApi(app, Studio.demoRequest || window.fetch.bind(window));
    app.metadata = Studio.createMetadata(app);
    app.sources = Studio.createSources(app);
    app.covers = Studio.createCovers(app);
    app.comparison = Studio.createComparison(app);
    app.library = Studio.createLibrary(app);
    app.audit = Studio.createAudit(app);
    app.queue = Studio.createQueue(app);
    app.gallery = Studio.createGallery(app);
    app.history = Studio.createHistory(app);
    app.navigation = Studio.createNavigation(app);
    app.settings = Studio.createSettings(app);
    app.profiles = Studio.createProfiles(app);
    Studio.bindSave(app);

    app.ui.updateLanguage();
    app.metadata.renderMetadataSources();
    app.metadata.preview();
    app.comparison.updateReviewState();
    app.navigation.switchModule(app.state.activeView);
    app.gallery.renderGallery();
    Studio.setupDemo?.(app);
})();
