"use strict";

Studio.createQueue = function (app) {
    const {state} = app;
    const {byId, translate} = app.ui;

    let queue = [];

    function queueActive() {return queue.length > 0 && queue[0].folder === state.reviewedReportSelection?.folder;}
    function showQueued() {
        byId("queue").hidden = !queue.length;
        if (queue.length) {
            byId("queue-count").textContent = translate("Po zapisie następna · ","Next after save · ") + queue.length;
            app.sources.openBook(queue[0]);
        } else app.navigation.navigate("report");
    }
    function advanceQueue() {
        if (state.dirty && !app.sources.allowReset()) return;
        state.dirty = false;
        queue.shift();
        if (!queue.length) app.comparison.resetReview();
        showQueued();
    }
    byId("start-queue").onclick = () => {
        if (app.sources.opfPathInput.disabled || !app.sources.allowReset()) return;
        state.dirty = false;
        queue = app.library.filteredBooks(state.reportData, app.library.reportSearch.value.trim().toLocaleLowerCase()).map(b=>({...b}));
        showQueued();
    };
    byId("queue-next").onclick = () => { if (!app.sources.opfPathInput.disabled) advanceQueue(); };
    function endQueue() {
        queue = [];
        byId("queue").hidden = true;
    }
    byId("queue-end").onclick = endQueue;

    return {
        endQueue, advanceQueue, queueActive
    };
};
