"use strict";

Studio.createNavigation = function (app) {
    const {state} = app;
    const {byId, translate} = app.ui;

    let lastEditor = "sources";

    const viewTitles = {
        profiles: ["Profile pobierania", "Source profiles"],
        sources: ["Źródła danych", "Data sources"],
        results: ["Pobrane metadane", "Fetched metadata"],
        "sync-panel": ["Porównanie i zapis", "Compare and save"],
        report: ["Stan biblioteki", "Library report"],
        covers: ["Okładki", "Covers"],
        history: ["Historia zmian", "Change history"],
    };
    const viewButtons = [...document.querySelectorAll("[data-view]")];

    const viewDescriptions = {
        profiles: ["Wybierz pola i ustal kolejność źródeł dla każdego z nich.", "Choose fields and set source priority for each one."],
        covers: ["Wybierz książkę, aby porównać i wymienić okładkę.", "Choose a book to review or replace its cover."],
        history: ["Ostatnie 200 zapisów w tej aplikacji. Przywracane wartości sprawdzisz przed zapisem.", "The last 200 saves. Review previous values before saving."],
        sources: ["Wybierz źródła i przygotuj dane książki do edycji.", "Choose sources and prepare book metadata."],
        results: ["Edytuj pobrane wartości lub skopiuj je do Calibre.", "Edit fetched values or copy them to Calibre."],
        "sync-panel": ["Porównaj obecne i proponowane wartości, a następnie wybierz zmiany.", "Compare current and proposed values, then select changes."],
        report: ["Znajdź książki wymagające uzupełnienia i przejdź do ich edycji.", "Find books with missing data and open them for editing."],
    };
    const workflowViews = ["sources", "results", "sync-panel"];

    function updateViewTitle() {
        byId("page-title").textContent = translate(...viewTitles[state.activeView]);
        document.querySelector(".nav").setAttribute("aria-label", translate("Nawigacja", "Navigation"));
    }

    function navigate(view, focusHeading = true) {
        if (byId(view).hidden) return;
        state.activeView = view;
        switchModule(view);
        for (const button of viewButtons) {
            const selected = button.dataset.view === view;
            byId(button.dataset.view).classList.toggle("view-off", !selected);
            if (selected) button.setAttribute("aria-current", "page");
            else button.removeAttribute("aria-current");
        }
        updateViewTitle();
        refreshContext();
        window.scrollTo(0, 0);
        if (focusHeading) byId(view === "sources" ? "sources-heading" : "page-title").focus({preventScroll: true});
    }

    function updateWorkflowNavigation() {
        for (const button of viewButtons) {
            button.disabled = byId(button.dataset.view).hidden;
        }
        byId("review-next").hidden = byId("sync-panel").hidden;
        if (byId(state.activeView).hidden) navigate("sources");
        else refreshContext();
    }

    for (const button of viewButtons) {
        button.addEventListener("click", () => navigate(button.dataset.view));
    }
    byId("review-next").addEventListener("click", () => navigate("sync-panel"));

    document.addEventListener("keydown", (event) => {
        if (event.defaultPrevented || event.repeat || event.isComposing ||
            event.metaKey || !event.ctrlKey || !event.shiftKey || event.altKey || event.getModifierState("AltGraph") ||
            document.querySelector("dialog[open]")) return;

        const view = byId(state.activeView);
        if (view.hidden || view.getAttribute("aria-busy") === "true") return;
        if (state.activeView === "report" && byId("opf-path").disabled) return;

        if (!/^Digit[5-9]$/.test(event.code)) return;
        const shortcut = "Control+Shift+" + event.code.slice(-1);
        const button = [...view.querySelectorAll("button[aria-keyshortcuts]")]
            .find((control) => control.getAttribute("aria-keyshortcuts") === shortcut);
        if (!button || button.hidden || button.disabled) return;
        event.preventDefault();
        button.click();
    });

    function refreshContext() {
        const stage = workflowViews.indexOf(state.activeView);
        const loaded = !byId("results").hidden || !byId("sync-panel").hidden;
        const current = state.calibreRecord?.current;
        const steps = state.savedReview ? 3 : state.calibreRecord ? 2 : loaded ? 1 : 0;
        byId("page-eyebrow").textContent = state.activeView === "profiles" ? translate("KONFIGURACJA", "CONFIGURATION") : stage < 0 ? translate("BIBLIOTEKA", "LIBRARY") :
            translate("EDYTOR  /  ", "EDITOR  /  ") + String(stage + 1).padStart(2, "0");
        byId("page-desc").textContent = translate(...viewDescriptions[state.activeView]);
        byId("side-title").textContent = loaded
            ? byId("f-title").value || current?.["Tytuł"] || translate("Wczytane dane", "Loaded data")
            : translate("Brak wczytanej książki", "No book loaded");
        byId("side-sub").textContent = loaded
            ? byId("f-authors").value || current?.["Autorzy"] || ""
            : translate("Zacznij od wybrania źródeł.", "Start by choosing sources.");
        byId("side-progress-fill").value = steps;
        byId("side-progress-text").textContent = translate(...[
            ["Wybierz źródła", "Select sources"], ["Pobrano dane", "Data loaded"],
            ["Oczekuje na zatwierdzenie", "Awaiting review"], ["Zapisano zmiany", "Changes saved"]
        ][steps]);
        for (const button of viewButtons) {
            const index = workflowViews.indexOf(button.dataset.view);
            button.dataset.done = String(index === 0 ? loaded : index === 1 ? state.fetchedSources.length > 0 : index === 2 && state.savedReview);
        }
        const art = byId("results").querySelector(".bookicon");
        const cover = state.calibreRecord?.cover;
        if (cover) {
            const image = art.querySelector("img") || document.createElement("img");
            const src = "data:image/jpeg;base64," + cover;
            if (image.getAttribute("src") !== src) image.src = src;
            if (!image.parentElement) art.replaceChildren(image);
        } else if (art.firstElementChild) {
            art.textContent = "▤";
        }
    }

    byId("side-settings").addEventListener("click", () => byId("library-settings").click());
    byId("side-shortcuts").addEventListener("click", () => byId("shortcut-dialog").showModal());
    byId("back-sources").addEventListener("click", () => navigate("sources"));

    function switchModule(view) {
        const editor = workflowViews.includes(view);
        if (editor) lastEditor = view;
        document.body.dataset.module = editor ? "editor" : view;
        if (editor) byId("open-editor").setAttribute("aria-current", "page");
        else byId("open-editor").removeAttribute("aria-current");
        if (view === "covers") app.gallery.renderGallery();
        if (view === "history") app.history.renderHistory();
        app.settings.applyAppearance();
    }
    byId("open-editor").onclick = () => navigate(byId(lastEditor).hidden ? "sources" : lastEditor);

    return {
        navigate, updateWorkflowNavigation, refreshContext, updateViewTitle, switchModule
    };
};
