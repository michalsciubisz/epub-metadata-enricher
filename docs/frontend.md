# Frontend development

Start the local app with `.\venv\Scripts\python.exe main.py`. The app and the offline demo share the views, styles and interaction logic in `calibre-ui/`. No JavaScript build step is required.

## Where to make changes

| Feature | HTML in `views/` | JavaScript in `js/` | Styles in `css/` |
| --- | --- | --- | --- |
| Navigation and keyboard shortcuts | header, navigation, shortcuts | navigation | navigation |
| Interactive example pages | profiles | source-map | source-map |
| Source profiles and per-field fallback | profiles, sources | profiles, profile-rules | profiles |
| Source forms and loading a book | sources | sources | sources |
| Field definitions, editions and previews | metadata | metadata | metadata |
| Review and approved changes | comparison | comparison, save | comparison |
| Cover selection and inspection | comparison, cover-dialogs | covers | covers |
| Library filters, audit, CSV and work queue | library, navigation | library, audit, queue | library, navigation |
| Cover gallery and thumbnails | gallery | gallery | gallery |
| Change history | history | history | history |
| Language, theme, layout and library location | header, settings | settings | settings, layouts |

Shared DOM, translation, notification and clipboard helpers live in `js/ui.js`. Put requests in `js/api.js`. Use `css/base.css` for theme variables and `css/components.css` for reusable controls. The import order in `style.css` places layout overrides after shared controls. Profile styles include the final navigation adjustments.

## Startup and data flow

1. The server calls `tools.frontend.index_html()` to expand view comments in `calibre-ui/index.html`. The server registers JavaScript and CSS assets at startup. Restart it after adding or renaming files.
2. `studio.js` defines the shared factory registry and initial session. Deferred scripts register factories in document order. This also works when opening the demo via `file://`.
3. `script.js` creates a private `app`, wires the modules and renders the initial view. Keep view-specific state inside its factory. Put data that travels between views in `app.state`. Access modules created later from event handlers or after startup.
4. `comparison.selectedChanges()` provides the selected fields, modes and replacements requiring confirmation. `covers.saveOptions()` supplies the approved cover and size options. `save.js` checks for hidden selections, requests confirmation when needed and sends the record revision with the changes.

## Add a view

1. Add a section with a unique ID and class `panel view-off` to `views/example.html`. Insert `<!-- view: example -->` inside the main element in the shell. Use Polish text and `data-en` on text-only elements.
2. Add a button with `data-view="example"` in `views/header.html` for a new top-level view. Register its title and description in `js/navigation.js`. For an editor step, update the sidebar, workflow sequence and progress indicator together.
3. For interactive views, add a factory such as `Studio.createExample(app)` in `js/example.js`. Include its deferred script before `script.js` and initialize the factory there. Return only the methods other modules need. Use `app.ui.translate` for dynamic text.
4. Import view styles in `style.css` before `layouts.css`. Check narrow and wide layouts, both languages and both themes.

## Update the offline demo

Run the following command from the project root after changing HTML or script references.

```powershell
.\venv\Scripts\python.exe -m tools.build_mockup
```

Open `mockup/index.html` directly. The generated page loads the same CSS and JavaScript files, so edits to existing modules only require a reload. Keep the adjacent `calibre-ui/` and `graphics/` folders available. Add simulated API responses to `mockup/demo.js` and demo-only controls to `mockup/enhancements.js`. The demo injects a request handler without replacing the browser's global fetch function.

Check the app over HTTP and the demo offline. Exercise loading, switching views, filtering, comparing and returning to the report. Use a temporary Calibre library for save or synchronization tests.
