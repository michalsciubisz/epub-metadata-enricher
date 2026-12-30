"use strict";

Studio.createComparison = function (app) {
    const {state} = app;
    const {byId, notify, translate} = app.ui;

    const reviewFields = new Map();

    function renderCalibreReview(selected) {
        const container = byId("sync-fields");
        const previousModes = new Map([...reviewFields].map(([key,row]) => [key, row.mode?.value]));
        container.replaceChildren();
        reviewFields.clear();
        const current = state.calibreRecord.current;
        app.sources.setSourceBook({title: current["Tytuł"], authors: current["Autorzy"]});
        app.covers.showCover("current-cover", state.calibreRecord.cover);
        byId("no-cover").hidden = Boolean(state.calibreRecord.cover);
        byId("sync-book").textContent = [current["Tytuł"], current["Autorzy"], "ID " + state.calibreRecord.id]
            .filter(Boolean).join(" · ");
        for (const [heading, headingEn, entries] of app.metadata.groups) {
            const section = document.createElement("section");
            section.className = "sync-group";
            const groupTitle = document.createElement("h4");
            groupTitle.textContent = translate(heading, headingEn);
            section.append(groupTitle);
            container.append(section);
            for (const [label, en, key, , dataKey = label] of entries) {
                if (!app.profiles.enabled(dataKey) || !(dataKey in current)) continue;
                const row = document.createElement("div");
                row.className = "sync-row";
                const pick = document.createElement("input");
                pick.type = "checkbox";
                pick.id = "sync-" + key;
                pick.checked = selected === undefined ? !current[dataKey] && !byId("edition-warning").textContent : selected.has(dataKey);
                const caption = document.createElement("span");
                caption.textContent = translate(label, en);
                const before = document.createElement("div");
                const beforeLabel = document.createElement("span");
                beforeLabel.className = "muted mini sync-label";
                beforeLabel.textContent = translate("W Calibre", "In Calibre");
                const existing = document.createElement("div");
                existing.className = "sync-existing";
                existing.textContent = current[dataKey] || translate("Brak danych", "No data");
                before.append(beforeLabel, existing);
                const after = document.createElement("label");
                const afterLabel = document.createElement("span");
                afterLabel.className = "muted mini sync-label";
                afterLabel.textContent = translate("Propozycja", "Proposed value");
                const proposal = app.metadata.fields.get(dataKey);
                const edit = document.createElement(key === "description" || key === "ids" ? "textarea" : "input");
                edit.value = proposal.value;
                edit.setAttribute("aria-label", afterLabel.textContent + " · " + caption.textContent);
                edit.addEventListener("input", () => { proposal.value = edit.value; delete proposal.labels[0].dataset.origin; app.metadata.preview(); updateReviewState(); });
                pick.addEventListener("change", updateReviewState);
                after.append(afterLabel, edit);
                let mode;
                if (["Ids", "Tagi"].includes(dataKey)) {
                    mode = document.createElement("select");
                    mode.className = "quiet merge-mode";
                    mode.setAttribute("aria-label", translate("Sposób zapisu ", "Save mode ") + caption.textContent);
                    mode.add(new Option(translate("Scal z obecnymi", "Merge with current"), "merge"));
                    if (dataKey !== "Ids" || app.profiles.allowIdReplacement()) {
                        mode.add(new Option(translate("Zastąp całość", "Replace all"), "replace"));
                    }
                    mode.value = previousModes.get(dataKey) || "merge";
                    mode.addEventListener("change", updateReviewState);
                    after.append(mode);
                }
                const choice = document.createElement("div");
                choice.className = "sync-choice";
                const choiceText = document.createElement("div");
                const badge = document.createElement("span");
                badge.className = "sync-state";
                const pickLabel = document.createElement("label");
                pickLabel.className = "row-pick";
                const decision = document.createElement("span");
                pickLabel.append(pick, decision);
                pick.setAttribute("aria-label", translate("Zapisz pole: ", "Save field: ") + caption.textContent);
                choiceText.append(caption, badge, pickLabel);
                choice.append(choiceText);
                row.append(choice, before, after);
                section.append(row);
                reviewFields.set(dataKey, {pick, edit, mode, row, badge, caption, decision, current: current[dataKey], description: key === "description"});
            }
        }
        for (const section of [...container.children]) if (!section.querySelector(".sync-row")) section.remove();
        renderReviewJumps(container);
        byId("sync-review").hidden = false;
        app.metadata.updateCoverSearch(current);
        updateReviewState();
    }

    function refreshCalibreReview() {
        if (!state.calibreRecord) return;
        const selected = new Set([...reviewFields].filter(([, row]) => row.pick.checked).map(([key]) => key));
        renderCalibreReview(selected);
    }

    byId("fields").addEventListener("input", (event) => {
        for (const [key, row] of reviewFields) {
            if (app.metadata.fields.get(key) === event.target) row.edit.value = event.target.value;
        }
        updateReviewState();
    });
    function fieldState(field) {
        const before = String(field.current ?? "").trim();
        const after = field.description ? field.edit.value.trim().replace(/\s+/g, " ") : field.edit.value.trim();
        return !after ? "empty" : before === after ? "same" : !before ? "missing" : "changed";
    }

    function selectedChanges() {
        const fields = {};
        const modes = {};
        const replacements = [];
        for (const [key, row] of reviewFields) {
            if (!app.profiles.enabled(key) || !row.pick.checked || !["missing", "changed"].includes(fieldState(row))) continue;
            fields[key] = row.edit.value;
            if (!row.mode) continue;
            modes[key] = row.mode.value;
            if (modes[key] === "replace" && row.current) replacements.push(key);
        }
        return {fields, modes, replacements};
    }

    function updateReviewState() {
        const labels = {empty: ["Brak propozycji", "No proposal"], same: ["Bez zmian", "Unchanged"], missing: ["Do uzupełnienia", "Missing value"], changed: ["Różnica", "Changed"]};
        const query = byId("review-search").value.trim().toLocaleLowerCase();
        let hiddenPicks = 0, available = 0, selected = 0, missing = 0, changed = 0, selectedMissing = 0;
        for (const field of reviewFields.values()) {
            const status = fieldState(field);
            const eligible = status === "missing" || status === "changed";
            if (!eligible) field.pick.checked = false;
            field.pick.disabled = state.saving || !eligible;
            field.edit.disabled = state.saving;
            if (field.mode) field.mode.disabled = state.saving;
            field.row.dataset.state = status;
            field.row.classList.toggle("selected", field.pick.checked);
            field.badge.textContent = translate(...labels[status]);
            const matches = [field.caption.textContent, field.current, field.edit.value]
                .join(" ").toLocaleLowerCase().includes(query);
            field.row.hidden = (!matches || (byId("sync-filter").checked && !eligible))
                && document.activeElement !== field.edit;
            if (field.row.hidden && field.pick.checked) hiddenPicks++;
            const decision = !eligible ? ["Niedostępne", "Unavailable"]
                : field.pick.checked ? ["Do zapisu", "Save"] : ["Pomiń", "Skip"];
            field.decision.textContent = translate(...decision);
            missing += Number(status === "missing");
            changed += Number(status === "changed");
            selectedMissing += Number(status === "missing" && field.pick.checked);
            available += Number(eligible);
            selected += Number(field.pick.checked);
        }
        for (const group of byId("sync-fields").querySelectorAll(".sync-group")) {
            group.hidden = ![...group.querySelectorAll(".sync-row")].some(row => !row.hidden);
        }
        const coverPick = byId("cover-pick");
        if (!state.replacementCover) coverPick.checked = false;
        coverPick.disabled = state.saving || !state.replacementCover;
        byId("sync-count").textContent = translate(`Pola z różnicami: ${available} z ${reviewFields.size}`, `Fields with changes: ${available} of ${reviewFields.size}`);
        byId("sync-summary").textContent = translate(`Wybrano: ${selected} pól${coverPick.checked ? " + okładka" : ""}`, `Selected: ${selected} fields${coverPick.checked ? " + cover" : ""}`);
        byId("reveal").hidden = !hiddenPicks;
        if (hiddenPicks) byId("sync-summary").textContent += translate(" · Ukryte: ", " · Hidden: ") + hiddenPicks;
        byId("sync-save").disabled = state.saving || (!selected && !coverPick.checked);
        for (const id of ["sync-select-all", "sync-select-missing", "sync-clear", "sync-filter"]) byId(id).disabled = state.saving;
        byId("stat-missing").textContent = missing;
        byId("stat-changed").textContent = changed;
        byId("stat-selected").textContent = selected;
        byId("review-empty").hidden = !reviewFields.size || !!byId("sync-fields").querySelector(".sync-row:not([hidden])");
        byId("sync-select-all").setAttribute("aria-pressed", String(available > 0 && selected === available));
        byId("sync-select-missing").setAttribute("aria-pressed", String(missing > 0 && selected === missing && selectedMissing === missing));
        byId("sync-clear").setAttribute("aria-pressed", String(selected === 0 && !coverPick.checked));
        byId("review-search").disabled = state.saving;
        updateReviewJumps();
        byId("language").disabled = state.saving;
        for (const input of app.metadata.fields.values()) input.disabled = state.saving;
    }
    for (const [id, mode] of [["sync-select-all", "all"], ["sync-select-missing", "missing"], ["sync-clear", "none"]]) {
        byId(id).addEventListener("click", () => {
            for (const field of reviewFields.values()) {
                const status = fieldState(field);
                field.pick.checked = mode === "all" ? ["missing", "changed"].includes(status) : mode === "missing" && status === "missing";
            }
            if (mode === "none") byId("cover-pick").checked = false;
            updateReviewState();
        });
    }
    byId("sync-filter").addEventListener("change", () => {
        updateReviewState();
        if (byId("sync-filter").checked && !byId("sync-fields").querySelector(".sync-row:not([hidden])")) {
            notify(translate("Brak różnic do wyświetlenia.", "No differences to display."));
        }
    });
    byId("cover-pick").addEventListener("change", updateReviewState);
    byId("sync-fields").addEventListener("focusout", () => setTimeout(updateReviewState, 0));
    function resetReview() {
        state.dirty = state.savedReview = false;
        byId("edition-warning").hidden = true;
        byId("edition-warning").textContent = "";
        state.calibreRecord = undefined;
        state.fetchedSources = [];
        app.metadata.renderMetadataSources();
        state.reviewedPath = undefined;
        state.reviewedReportSelection = undefined;
        reviewFields.clear();
        byId("sync-fields").replaceChildren();
        byId("sync-filter").checked = false;
        byId("review-search").value = "";
        byId("metadata-search").value = "";
        app.metadata.filterMetadata();
        app.covers.clearReplacement();
        byId("sync-panel").hidden = true;
        byId("sync-review").hidden = true;
        byId("results").hidden = true;
        byId("lc-images").hidden = true;
        byId("gr-images").hidden = true;
        app.navigation.updateWorkflowNavigation();
    }

    function renderReviewJumps(container) {
        const buttons = [...container.children].map((group) => {
            const button = document.createElement("button");
            button.type = "button";
            button.textContent = group.querySelector("h4").textContent;
            button.addEventListener("click", () => group.scrollIntoView({block: "start"}));
            return button;
        });
        byId("review-jump-list").replaceChildren(...buttons);
    }

    function updateReviewJumps() {
        const sections = byId("sync-fields").children;
        for (const [index, button] of [...byId("review-jump-list").children].entries()) {
            button.hidden = !sections[index] || sections[index].hidden;
        }
    }

    byId("review-search").addEventListener("input", updateReviewState);

    byId("reveal").onclick = () => {
        byId("review-search").value = "";
        byId("sync-filter").checked = false;
        updateReviewState();
        byId("sync-fields").scrollIntoView();
    };
    for (const id of ["sync-fields", "fields", "cover-pick"]) {
        byId(id).addEventListener("input", () => {
            state.dirty = true;
            state.savedReview = false;
            app.navigation.refreshContext();
        });
    }

    return {
        selectedChanges, renderCalibreReview, refreshCalibreReview, updateReviewState, resetReview
    };
};
