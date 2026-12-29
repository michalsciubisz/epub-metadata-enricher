# Metadata for Calibre

This local web app retrieves book metadata and compares it with the current Calibre record. Enter the URL for a specific edition on Goodreads or Lubimyczytać, or provide both URLs. Click **Load metadata** to fetch the pages and see which fields you can copy. To work with a Calibre record, enter the path to its `metadata.opf` file or book folder. You can enter the path on its own to load the current metadata from Calibre.

Goodreads provides tags and a book ID, among other fields. When you provide a Lubimyczytać URL, the edition details from that source take priority. If Goodreads shows a verification screen or the app cannot read its book details, the app displays the Lubimyczytać metadata when you provide a working edition URL. The Goodreads status appears next to its URL. After a verification screen or an HTTP 429 response, the app pauses new Goodreads requests for at least 60 seconds. You can still load data from Lubimyczytać during that time. You can edit and copy each result individually.

## Run on Windows

For the first run, create a virtual environment and install the dependencies. Run these commands in PowerShell from the project directory.

```powershell
python -m venv venv
.\venv\Scripts\python.exe -m pip install -r requirements.txt
```

Start the app with this command.

```powershell
.\venv\Scripts\python.exe main.py
```

The app opens in your default browser. You can also use the address shown in the terminal. To stop the app, press `Ctrl+C` in PowerShell.

After pasting a valid Calibre book path, use **Copy title** or **Copy title and authors** in the source form. The app reads these values from Calibre as soon as the path is entered.

## Read open tabs in Chrome or Edge

1. Open `chrome://extensions` in Chrome or `edge://extensions` in Edge.
2. Enable **Developer mode**, choose **Load unpacked**, and select this project's `browser-extension` folder.
3. In the same browser profile, open a book page on Goodreads, Lubimyczytać, or both. Open or return to the app. For each enabled source with exactly one open book tab, the extension fills its empty URL field. If multiple book tabs are open for one source, enter that URL manually. Use **Replace links from open tabs** to replace existing URLs for enabled sources with exactly one open book tab.
4. Leave **Use this source** checked for each site you want to use, then click **Load metadata**. Unchecking a source excludes its URL from the request and keeps it available in the form. To load only the Calibre record, uncheck both sources and enter the book path.

The extension sends the open tab's HTML to the local app. If it finds no matching tab, the app tries to fetch the page directly. If the Goodreads tab still shows a verification screen, complete verification in that tab and try loading the metadata again. The extension requires no access to cookies. After updating the extension files, reload it on the extensions page and refresh the app tab.

## Missing metadata report

The gear icon next to the theme button opens the settings for the library folder used by the report. The default path is `C:\OtherStuff\Biblioteca`. The app stores the setting in the local `.metadata-filler-settings.json` file in the project directory. The report skips subfolders whose names begin with a dot, including `.caltrash` and `.calnotes`.

## Save selected metadata to Calibre

In Calibre, open the selected book's folder and copy the full path to its `metadata.opf` file or to the folder itself. Close Calibre to release the library, then paste the path into the **Data sources** section. Click **Load metadata** to see the current metadata and cover alongside the proposed changes.

The comparison groups current and proposed values. You can select individual fields, all changes, or just missing values. Use the filter to hide fields with identical values. Blank and identical proposals are excluded from saving. **Save selected changes** updates the selected fields with nonempty values and replaces the cover if you selected a replacement. A blank field preserves the existing value. If a date contains only the month and year, the app saves the first day of that month. Calibre may move the book folder after an author or title change. Use the updated folder path the next time you load the book.

The app uses the `calibredb` command included with Calibre. Make sure it is available on your `PATH`. Custom columns appear in the preview if the library defines them with the lookup names `#originaltitle`, `#universe`, or `#pages`. Saving updates the library record. Embedding metadata in EPUB files is a separate operation.

Once metadata is loaded, the **Search images** link on each source card opens image results for that source's book title. After downloading a cover, select the JPG or WebP file in **Save to Calibre**, check the preview, select **Replace current cover**, and click **Save selected changes**. The app converts WebP to JPEG when saving and uses the first frame of an animated WebP. You can save the cover on its own. The app uses `calibre-debug`, which is included with Calibre, to save covers.

## Keyboard shortcuts

Use each shortcut in the specified view when its action is available. You can also open **Keyboard shortcuts** from the sidebar.

| Shortcut | View | Action |
| --- | --- | --- |
| Ctrl+Shift+5 | Sources | Copy the book title and authors. |
| Ctrl+Shift+6 | Sources | Load metadata from the specified sources or Calibre. |
| Ctrl+Shift+7 | Fetched metadata | Open the comparison with Calibre. |
| Ctrl+Shift+8 | Compare and save | Save the selected changes. |
| Ctrl+Shift+9 | Missing data | Open the first visible book in the Sources form. |
| Esc | Open dialog | Close the dialog. |
