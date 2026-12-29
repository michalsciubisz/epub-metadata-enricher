import os
from pathlib import Path

from tools.library_audit import audit_book, summarize

from tools.calibre_sync import (
    CUSTOM, SAVE_LOCK, STANDARD, metadata_values, opf_metadata, run_calibre,
)

LIBRARY_ROOT = Path(r"C:\OtherStuff\Biblioteca")
DEFAULT_FIELD = "Tytuł oryginału"
MAX_OPF_BYTES = 4 * 1024 * 1024


def synchronize_opf(root, field):
    validate_report_field(field)
    if not (root / "metadata.db").is_file():
        raise ValueError("W ustawionym folderze nie znaleziono pliku metadata.db biblioteki Calibre.")
    with SAVE_LOCK:
        run_calibre("calibredb", ["backup_metadata", "--with-library", str(root), "--all"], timeout=300)
        return library_report(root, field)


def validate_report_field(field):
    if not isinstance(field, str) or field not in (STANDARD | CUSTOM):
        raise ValueError("Wybierz obsługiwane pole metadanych.")


def library_report(root, field=DEFAULT_FIELD):
    validate_report_field(field)
    if not root.is_dir():
        raise ValueError("Nie można otworzyć folderu biblioteki.")

    available = set(STANDARD)
    items = []
    books = []
    errors = []
    scanned = 0

    def scan_error(error):
        errors.append(str(error.filename or root))

    for directory, subfolders, filenames in os.walk(root, onerror=scan_error):
        folder = Path(directory)
        subfolders[:] = [
            name for name in subfolders
            if not name.startswith(".") and not (folder / name).is_junction()
        ]
        for name in filenames:
            if name.lower() != "metadata.opf":
                continue
            path = folder / name
            scanned += 1
            try:
                if path.is_symlink() or not path.is_file():
                    raise ValueError("Nieobsługiwany plik OPF.")
                with path.open("rb") as stream:
                    xml = stream.read(MAX_OPF_BYTES + 1)
                if len(xml) > MAX_OPF_BYTES:
                    raise ValueError("Plik OPF przekracza 4 MiB.")
                values = metadata_values(opf_metadata(xml))
            except (OSError, ValueError, AttributeError):
                errors.append(str(path))
                continue

            available.update(values)
            items.append(audit_book(folder, filenames, values, STANDARD | CUSTOM))
            if field in items[-1]["issues"]:
                books.append({
                    "title": values["Tytuł"],
                    "authors": values["Autorzy"],
                    "folder": str(folder),
                })

    books.sort(key=lambda book: (book["title"].casefold(), book["folder"].casefold()))
    errors.sort(key=str.casefold)
    items.sort(key=lambda book: (book["title"].casefold(), book["folder"].casefold()))
    unavailable = sorted(set(CUSTOM) - available)
    for book in items:
        book["issues"] = [key for key in book["issues"] if key not in unavailable]
    return {"unavailable": unavailable, **summarize(items), "books": books, "scanned": scanned, "errors": errors}