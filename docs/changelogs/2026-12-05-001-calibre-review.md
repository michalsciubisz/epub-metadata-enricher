# 2026-12-05-001 — Calibre review

- `index.html`: grouped comparison controls, cover opt-in, sticky save summary.
- `style.css`: responsive comparison rows, selection states, cover cards, dark theme compatibility.
- `script.js`: state classification, bulk selection, filtering, explicit cover authorization, save locking, preservation of selected fields on language change.
- `tests/test_review.py`: local Chromium verification of selection, filtering, language switching, simulated save payload, cover opt-in, mobile width and JavaScript errors. Passed.
- JavaScript syntax check (`node --check script.js`): passed.
- No application dependencies or API contract changes. Playwright is a local test dependency only.
- Backend, live external sources, actual OPF writes and full repository README were not provided; integration verification remains outstanding. Merge README-update.md and changelog entries into existing files rather than replacing them.
