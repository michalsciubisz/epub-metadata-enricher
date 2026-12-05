document.addEventListener("click", async (event) => {
    if (!event.isTrusted || !["/", "/index.html"].includes(location.pathname)) return;
    const button = event.target.closest("#extract");
    if (!button || button.disabled || !document.querySelector('meta[name="calibre-metadata-app"]')) return;

    const id = crypto.randomUUID();
    button.dataset.browserCapture = id;
    let pages = {};
    try {
        pages = await chrome.runtime.sendMessage({
            type: "capture-books",
            gr: document.getElementById("gr-url").value,
            lc: document.getElementById("lc-url").value,
        }) || {};
    } catch {
        // The local app can still use its usual HTTP download.
    }
    window.dispatchEvent(new CustomEvent("calibre-metadata-pages", {detail: {id, pages}}));
}, true);
