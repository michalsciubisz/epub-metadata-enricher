"use strict";

// Classic deferred scripts also run from file:// in the offline demo.
const Studio = {
    createSession() {
        return {
            activeView: "sources",
            calibreRecord: null,
            fetchedSources: [],
            reviewedPath: undefined,
            replacementCover: "",
            coverLimit: null,
            saving: false,
            dirty: false,
            savedReview: false,
            reportData: null,
            reportSelection: undefined,
            reviewedReportSelection: undefined,
        };
    },
};
