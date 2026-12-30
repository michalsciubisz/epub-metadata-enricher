"use strict";

Studio.createProfiles = function (app) {
    const {byId, translate:t, notify, node, localized} = app.ui;
    const engine = Studio.profileRules(app.metadata.groups);
    const sourceMap = Studio.createSourceMap(engine, app.ui);
    const picker = byId("source-profile");
    const editor = byId("profile-editor");
    const list = byId("profile-list");
    const name = byId("profile-name");
    const grid = byId("profile-rules");
    let store = {items:[], active:"default", revision:""};
    let draft, dirty = false, pending = false, locked = false;
    const presets = () => [
        {id:"default", name:t("Standardowy","Standard"), rules:null},
        {id:"pl", name:t("Polskie wydanie · LC + Goodreads","Polish edition · LC + Goodreads"), rules:engine.polish},
        {id:"en", name:t("Angielskie wydanie · Goodreads","English edition · Goodreads"), rules:engine.english},
    ];
    const all = () => [...presets(), ...store.items];
    const find = id => all().find(item => item.id === id);
    const active = () => find(store.active);
    const builtIn = () => presets().some(item => item.id === draft.id);
    const allowed = source => !active().rules || Object.values(active().rules).some(mode => mode.split("-").includes(source));

    function fill(select, id) {
        select.replaceChildren(...all().map(item => new Option(item.name, item.id)));
        if (!id) select.add(new Option(t("Nowy profil","New profile"),""));
        select.value = id;
    }

    function showActive(reset) {
        fill(picker, store.active);
        byId("profile-summary").textContent = active().rules
            ? t("Aktywne pola · ","Enabled fields · ") + Object.keys(active().rules).length
            : t("Dotychczasowe zasady pobierania","Original source rules");
        for (const source of ["lc","gr"]) {
            const toggle = byId(source+"-enabled");
            toggle.closest(".source").hidden = !allowed(source);
            if (reset) toggle.checked = allowed(source);
        }
        document.querySelector(".sourcegrid").classList.toggle("single", !allowed("lc") || !allowed("gr"));
        if (reset) app.sources.rememberSources();
        app.metadata.filterMetadata();
    }

    function count() {
        byId("profile-count").textContent = t("Włączone pola · ","Enabled fields · ") +
            Object.keys(draft.rules || {}).length + " / " + engine.catalog.length;
    }

    function render() {
        sourceMap.update(draft);
        const fixed = builtIn();
        fill(list,draft.id);
        name.value = draft.name;
        name.disabled = fixed;
        byId("profile-delete").disabled = fixed || !draft.id;
        byId("profile-save").textContent = fixed ? t("Użyj profilu","Use profile") : t("Zapisz i użyj","Save and use");
        byId("profile-help").textContent = !draft.rules
            ? t("Standardowy profil zachowuje obecne zasady. Utwórz nowy profil lub skopiuj gotowy zestaw dla wydania polskiego albo angielskiego.",
                "Standard keeps the original logic. Create a new profile or duplicate the Polish or English preset.")
            : (fixed ? t("Duplikuj profil, aby go edytować. ","Duplicate to edit. ") : "") +
              t("Drugie źródło jest używane tylko przy braku wartości w pierwszym. Jedno źródło oznacza brak uzupełniania z drugiego. Wyłączone pola znikają z wyników i porównania.",
                "The second source is used only if the first is empty. A single source has no fallback. Disabled fields are hidden in results and review.");
        for (const id of ["profile-all","profile-none"]) byId(id).disabled = fixed;
        byId("profile-copy").disabled = !draft.rules;
        byId("profile-count").parentElement.hidden = !draft.rules;
        grid.replaceChildren();
        if (!draft.rules) return;
        for (const {key,pl,en,options} of engine.catalog) {
            const row = node("div");
            const label = node("label");
            const box = node("input");
            box.type = "checkbox";
            box.checked = Boolean(draft.rules[key]);
            box.disabled = fixed;
            box.dataset.field = key;
            label.append(box, t(pl,en));
            const select = node("select");
            select.setAttribute("aria-label",t(pl,en));
            for (const mode of options) {
                const text = engine.choices[mode];
                select.add(new Option(t(text,text.replace("tytuł","title")),mode));
            }
            select.value = draft.rules[key] || options[0];
            select.disabled = fixed || !box.checked;
            select.onchange = box.onchange = () => {
                dirty = true;
                select.disabled = !box.checked;
                if (box.checked) draft.rules[key] = select.value;
                else delete draft.rules[key];
                sourceMap.update(draft);
                count();
            };
            const link = node("button", t("Pokaż","Show"), "textbtn map-link");
            link.type = "button";
            link.setAttribute("aria-label", t("Pokaż źródło · ","Show source · ") + t(pl,en));
            link.onclick = () => sourceMap.open(key);
            row.append(label, select, link);
            grid.append(row);
        }
        count();
    }

    function edit(item) {
        draft = structuredClone(item);
        dirty = false;
        render();
    }

    function discard() {
        return !dirty || confirm(t("Odrzucić niezapisane zmiany profilu?","Discard unsaved profile changes?"));
    }

    function lock(value) {
        locked = value;
        picker.disabled = editor.disabled = locked || pending;
        byId("extract").disabled = locked || pending;
    }

    async function persist(items, id, openSources, resetDraft) {
        const change = id !== store.active || items.find(item => item.id === id) !== store.items.find(item => item.id === id);
        picker.value = store.active;
        if (locked || pending || (change && !app.sources.allowReset())) return;
        pending = true;
        app.sources.lockInputs(true);
        try {
            const saved = await app.api.calibreRequest("profiles",{items, active:id, revision:store.revision});
            store = saved;
            if (change) {
                app.comparison.resetReview();
                for (const input of app.metadata.fields.values()) input.value = "";
                app.metadata.preview();
            }
            showActive(change);
            if (resetDraft || !dirty) edit(active());
            else fill(list,draft.id);
            if (openSources) app.navigation.navigate("sources");
            notify(t("Aktywny profil · ","Active profile · ") + active().name);
        } catch (error) {
            notify(error.message,7500);
        } finally {
            pending = false;
            app.sources.lockInputs(false);
        }
    }

    picker.onchange = () => persist(store.items,picker.value,false,false);
    byId("manage-profiles").onclick = () => app.navigation.navigate("profiles");
    list.onchange = () => {
        if (list.value && discard()) edit(find(list.value));
        else list.value = draft.id;
    };
    name.oninput = () => { draft.name = name.value; dirty = true; };
    byId("profile-new").onclick = () => {
        if (!discard()) return;
        edit({id:"", name:"", rules:{}});
        name.focus();
    };
    byId("profile-copy").onclick = () => {
        edit({...draft, id:"", name:(draft.name + t(" · kopia"," · copy")).slice(0,80)});
        dirty = true;
        name.select();
    };
    byId("profile-reset").onclick = () => edit(find(draft.id || store.active));
    for (const action of ["all","none"]) byId("profile-"+action).onclick = () => {
        for (const box of grid.querySelectorAll("input")) {
            box.checked = action === "all";
            box.onchange();
        }
    };
    byId("profile-save").onclick = () => {
        if (builtIn()) return persist(store.items, draft.id, true,true);
        const item = {...draft, name:name.value.trim(), id:draft.id || crypto.randomUUID()};
        if (!item.name || all().some(p => p.id !== item.id && p.name.toLowerCase() === item.name.toLowerCase())) {
            return notify(t("Podaj unikalną nazwę profilu.","Enter a unique profile name."));
        }
        if (!Object.keys(item.rules).length) return notify(t("Włącz przynajmniej jedno pole.","Enable at least one field."));
        return persist([...store.items.filter(p => p.id !== item.id), item],item.id,true,true);
    };
    byId("profile-delete").onclick = () => {
        if (confirm(t("Usunąć profil? ","Delete profile? ") + draft.name)) {
            persist(store.items.filter(p => p.id !== draft.id),draft.id === store.active ? "default" : store.active,false,true);
        }
    };
    window.addEventListener("beforeunload", event => {
        if (dirty) { event.preventDefault(); event.returnValue = true; }
    });
    localized.push(() => {
        if (!draft) return;
        if (builtIn()) draft = find(draft.id);
        render();
        showActive(false);
    });

    pending = true;
    byId("extract").disabled = true;
    app.api.calibreRequest("profiles",{}).then(saved => {
        if (saved.items) store = saved;
        showActive(store.active !== "default");
        edit(active());
        pending = false;
        lock(locked);
    }).catch(() => {
        byId("profile-summary").textContent = t("Nie udało się odczytać profili. Odśwież stronę.","Could not load profiles. Reload the page.");
    });
    return {
        lock, allowed,
        allowIdReplacement: () => !active().rules || ["isbn","url","goodreads","asin"].every(key => active().rules[key]),
        enabled: key => engine.enabled(active().rules,key),
        resolve: data => engine.resolve(data,active().rules),
    };
};
