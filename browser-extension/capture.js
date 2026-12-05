const hosts = {gr: "goodreads.com", lc: "lubimyczytac.pl"};
const bookPaths = {
    gr: /^\/book\/show\/\d+(?:[.-][^/]+)?\/?$/,
    lc: /^\/ksiazka\/\d+(?:\/[^/]+)?\/?$/,
};
const maxPageBytes = 4 * 1024 * 1024;

function bookKey(value, source) {
    try {
        const url = new URL(value);
        const host = url.hostname.replace(/^www\./, "");
        if (!["http:", "https:"].includes(url.protocol) || url.username || url.password
            || url.port || host !== hosts[source] || !bookPaths[source].test(url.pathname)) return null;
        return host + decodeURIComponent(url.pathname).replace(/\/$/, "");
    } catch {
        return null;
    }
}

async function captureBook(value, source) {
    const key = bookKey(value, source);
    if (!key) return null;
    const host = hosts[source];
    const tabs = await chrome.tabs.query({url: [`https://${host}/*`, `https://www.${host}/*`]});
    for (const tab of tabs) {
        if (bookKey(tab.url, source) !== key) continue;
        try {
            const [frame] = await chrome.scripting.executeScript({
                target: {tabId: tab.id},
                args: [tab.url, maxPageBytes],
                func: (expectedUrl, limit) => {
                    if (location.href !== expectedUrl) return null;
                    const html = document.documentElement.outerHTML;
                    return new TextEncoder().encode(html).length <= limit ? html : null;
                },
            });
            if (frame?.result) return frame.result;
        } catch {
            // The tab may have closed or navigated after the query.
        }
    }
    return null;
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
    if (message?.type !== "capture-books" || sender.frameId !== 0
        || !sender.url || !/^http:\/\/127\.0\.0\.1:\d+\/(?:index\.html)?$/.test(sender.url)) return;
    Promise.allSettled(Object.keys(hosts).map(async (source) =>
        [source, await captureBook(message[source], source)]
    )).then((results) => {
        reply(Object.fromEntries(results
            .filter((result) => result.status === "fulfilled" && result.value[1])
            .map((result) => result.value)));
    });
    return true;
});
