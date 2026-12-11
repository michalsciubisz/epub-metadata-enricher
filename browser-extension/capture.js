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

function querySourceTabs(source) {
    const host = hosts[source];
    return chrome.tabs.query({url: [`https://${host}/*`, `https://www.${host}/*`]});
}

async function findBookUrl(source) {
    const tabs = await querySourceTabs(source);
    const books = tabs.filter((tab) => bookKey(tab.url, source));
    return books.length === 1 ? books[0].url : null;
}

async function captureBook(value, source) {
    const key = bookKey(value, source);
    if (!key) return null;
    const tabs = await querySourceTabs(source);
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
    if (sender.frameId !== 0 || !sender.url
        || !/^http:\/\/127\.0\.0\.1:\d+\/(?:index\.html)?$/.test(sender.url)) return;

    const sources = Object.keys(hosts);
    let lookup;
    if (message?.type === "find-book-urls" && Array.isArray(message.sources)) {
        lookup = sources.filter((source) => message.sources.includes(source))
            .map(async (source) => [source, await findBookUrl(source)]);
    } else if (message?.type === "capture-books") {
        lookup = sources.map(async (source) => [source, await captureBook(message[source], source)]);
    } else {
        return;
    }

    Promise.allSettled(lookup).then((results) => {
        reply(Object.fromEntries(results
            .filter((result) => result.status === "fulfilled" && result.value[1])
            .map((result) => result.value)));
    });
    return true;
});
