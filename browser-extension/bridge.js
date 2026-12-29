if (["/", "/index.html"].includes(location.pathname)
    && document.querySelector('meta[name="calibre-metadata-app"]')) {
    connectForm();
}

function connectForm() {
    const button = document.getElementById("extract");
    const fields = ["gr", "lc"].map((source) => ({
        source,
        input: document.getElementById(source + "-url"),
        enabled: document.getElementById(source + "-enabled"),
        revision: 0,
    }));
    if (!button || fields.some(({input, enabled}) => !input || !enabled)) return;

    const refresh = document.getElementById("refresh-source-links");

    async function fillLinks(replaceExisting = false) {
        if (document.hidden || button.disabled) return;
        const pending = fields.filter(({input, enabled}) => enabled.checked && (replaceExisting || !input.value.trim()))
            .map((field) => ({field, revision: ++field.revision}));
        if (!pending.length) return 0;

        let urls;
        try {
            urls = await chrome.runtime.sendMessage({
                type: "find-book-urls",
                sources: pending.map(({field}) => field.source),
            });
        } catch {
            return;
        }
        if (document.hidden || button.disabled) return;

        let updated = 0;
        for (const {field, revision} of pending) {
            const {source, input, enabled} = field;
            if (field.revision !== revision || !enabled.checked || !urls?.[source]) continue;
            if (input.value !== urls[source]) {
                input.value = urls[source];
                input.dispatchEvent(new Event("input", {bubbles: true}));
            }
            updated++;
        }
        return updated;
    }

    const fillEmptyFields = () => void fillLinks();
    if (refresh) {
        refresh.hidden = false;
        refresh.addEventListener("click", async (event) => {
            if (!event.isTrusted) return;
            const updated = await fillLinks(true);
            if (updated !== undefined) {
                window.dispatchEvent(new CustomEvent("calibre-metadata-links-refreshed", {detail: {updated}}));
            }
        });
    }

    for (const field of fields) {
        field.input.addEventListener("input", () => { field.revision++; });
        field.enabled.addEventListener("change", () => {
            field.revision++;
            if (field.enabled.checked) void fillEmptyFields();
        });
    }
    window.addEventListener("focus", fillEmptyFields);
    document.addEventListener("visibilitychange", fillEmptyFields);
    void fillEmptyFields();

    function captureSourcePages() {
        const values = Object.fromEntries(fields.map(({source, input, enabled}) =>
            [source, enabled.checked ? input.value.trim() : ""]));
        if (values.gr || values.lc) void capturePages(button, values);
    }

    document.addEventListener("click", (event) => {
        if (!event.isTrusted || button.disabled || event.target.closest("#extract") !== button) return;
        captureSourcePages();
    }, true);

    document.addEventListener("keydown", (event) => {
        if (!event.isTrusted || event.defaultPrevented || event.repeat || event.isComposing ||
            !event.shiftKey || event.metaKey || !event.ctrlKey || event.altKey ||
            event.getModifierState("AltGraph") || button.disabled || document.querySelector("dialog[open]")) return;
        if (!/^Digit[5-9]$/.test(event.code)) return;
        const shortcut = "Control+Shift+" + event.code.slice(-1);
        if (button.getAttribute("aria-keyshortcuts") !== shortcut ||
            !document.querySelector('[data-view="sources"][aria-current="page"]')) return;
        captureSourcePages();
    }, true);
}

async function capturePages(button, {gr, lc}) {
    const id = crypto.randomUUID();
    button.dataset.browserCapture = id;
    let pages = {};
    try {
        pages = await chrome.runtime.sendMessage({
            type: "capture-books",
            gr,
            lc,
        }) || {};
    } catch {
        // The local app can still use its usual HTTP download.
    }
    window.dispatchEvent(new CustomEvent("calibre-metadata-pages", {detail: {id, pages}}));
}
