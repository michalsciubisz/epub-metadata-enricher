"use strict";

Studio.createApi = function (app, transport) {
    const {translate} = app.ui;

    function request(url, data, signal) {
        return transport(url, data === undefined ? undefined : {
            method: "POST",
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify(data),
            signal,
        });
    }

    async function extract(payload) {
        const response = await request("/api/extract", payload);
        return {ok: response.ok, data: await response.json()};
    }

    async function thumbnail(folder) {
        const response = await request("/api/calibre/thumbnail", {folder});
        if (!response.ok) throw new Error("Thumbnail unavailable");
        return response.blob();
    }

    async function calibreRequest(action, data, signal) {
        const response = await request("/api/calibre/" + action, data, signal);
        const result = await response.json();
        if (!response.ok) {
            const message = result.code === "book_folder_in_use"
                ? translate(result.error, "Windows has locked the book folder. Close its preview or the program using it, then load the record again before retrying. To save only the other fields, deselect Title and Authors.")
                : result.error;
            throw new Error(message);
        }
        return result;
    }

    return {
        extract, thumbnail, calibreRequest
    };
};
