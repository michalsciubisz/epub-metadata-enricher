document.addEventListener("click", async (event) => {
    if (!event.isTrusted || !["/", "/index.html"].includes(location.pathname)) return;
    const button = event.target.closest("#extract");
    if (!button || button.disabled || !document.querySelector('meta[name="calibre-metadata-app"]')) return;

    const gr = document.getElementById("gr-url").value;
    const lc = document.getElementById("lc-url").value;
    if (!gr.trim() && !lc.trim()) return;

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
}, true);
