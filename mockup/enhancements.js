"use strict";

Studio.setupDemo = function (app) {
    const {byId} = app.ui;
    function fillDemo(review) {
        if (!app.sources.allowReset()) return;
        app.state.dirty = false;
        app.navigation.navigate("sources");
        for (const [id,value] of [["lc-url","https://lubimyczytac.pl/ksiazka/12345/diuna"],
            ["gr-url","https://www.goodreads.com/book/show/234225.Dune"],["opf-path",demoPath(0)]]) {
            byId(id).value=value;
            byId(id).dispatchEvent(new Event("input",{bubbles:true}));
        }
        byId("skip-results").checked = review;
        if (review) byId("extract").click();
    }
    byId("demo-fill").onclick = () => fillDemo(false);
    byId("demo-review").onclick = () => fillDemo(true);
    fillDemo(false);
};
