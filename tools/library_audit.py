"""Read-only checks on Calibre's OPF snapshots and adjacent files."""
from collections import Counter
from functools import lru_cache
from io import BytesIO
from pathlib import Path
import json

from PIL import Image, ImageOps

from tools.calibre_sync import MAX_COVER_BYTES, run_calibre
from tools.metadata import valid_isbn

EBOOKS = set("epub pdf mobi azw azw3 azw4 kfx cbz cbr txt fb2 fbz rtf doc docx odt html htmlz djvu lit lrf pdb prc kepub zip rar txtz chm cb7 cbt mp3 m4b".split())
CORE = {"Tytuł", "Autorzy", "Opis", "Język", "Wydawca", "Data wydania", "cover_missing",
        "cover_error", "ebook_missing", "Numer tomu"}
EXTRA = {
    "isbn_missing": "Brak ISBN", "isbn_invalid": "Niepoprawny ISBN",
    "duplicate": "Możliwe duplikaty", "short": "Opis poniżej 100 znaków",
    "cover_missing": "Brak okładki", "cover_error": "Błąd odczytu okładki",
    "cover_low": "Okładka poniżej 1000 px wysokości", "cover_large": "Okładka powyżej 10 MiB",
    "ebook_missing": "Brak rozpoznanego pliku książki",
}


@lru_cache(maxsize=1)
def cover_limit():
    try:
        raw = run_calibre("calibre-debug", ["-c", "import json;from calibre.utils.config_base import tweaks;print(json.dumps(tweaks['maximum_cover_size']))"])
        w, h = json.loads(raw)
        if int(w) > 0 and int(h) > 0:
            return [int(w), int(h)]
    except (ValueError, TypeError):
        pass
    return None


def inspect_cover(path, thumbnail=False):
    if path.is_symlink() or not path.is_file():
        raise ValueError("Brak dostępnej okładki.")
    with Image.open(path) as image:
        if image.format != "JPEG" or image.width * image.height > 40_000_000:
            raise ValueError("Nieobsługiwany obraz.")
        w, h = image.size
        if image.getexif().get(274, 1) in (5, 6, 7, 8):
            w, h = h, w
        image.draft("RGB", (170, 240))
        image.load()
        if thumbnail:
            image.thumbnail((180, 260))
            output = BytesIO()
            ImageOps.exif_transpose(image).convert("RGB").save(output, "JPEG", quality=83)
            return output.getvalue()
        return [w, h, path.stat().st_size]


def library_thumbnail(root, folder):
    try:
        path = Path(folder).resolve(strict=True)
        if not path.is_relative_to(root.resolve()) or not (path / "metadata.opf").is_file():
            raise ValueError()
        return inspect_cover(path / "cover.jpg", True)
    except (OSError, ValueError, TypeError, Image.DecompressionBombError) as error:
        raise ValueError("Miniatura niedostępna.") from error


def audit_book(folder, filenames, values, fields):
    issues = [key for key in fields if not values.get(key, "").strip()
              and (key != "Numer tomu" or values["Seria"].strip())]
    ids = dict(part.strip().partition(":")[::2] for part in values["Ids"].split(","))
    isbn = ids.get("isbn", "")
    if not valid_isbn(isbn):
        issues.append("isbn_invalid" if isbn else "isbn_missing")
    if 0 < len(values["Opis"].strip()) < 100:
        issues.append("short")
    if not any(Path(name).suffix.lower()[1:] in EBOOKS for name in filenames):
        issues.append("ebook_missing")
    cover = None
    if "cover.jpg" not in {name.lower() for name in filenames}:
        issues.append("cover_missing")
    else:
        try:
            cover = inspect_cover(folder / "cover.jpg")
            if cover[1] < 1000:
                issues.append("cover_low")
            if cover[2] > MAX_COVER_BYTES:
                issues.append("cover_large")
        except (OSError, ValueError, SyntaxError, Image.DecompressionBombError):
            issues.append("cover_error")
    return dict(title=values["Tytuł"], authors=values["Autorzy"], folder=str(folder),
                isbn=isbn, issues=issues, cover=cover)


def summarize(items):
    def identity(book):
        return tuple(" ".join(book[key].casefold().split()) for key in ("title", "authors"))

    titles = Counter(identity(book) for book in items)
    numbers = Counter(valid_isbn(book["isbn"]) for book in items)
    for book in items:
        key = identity(book)
        isbn = valid_isbn(book["isbn"])
        if (all(key) and titles[key] > 1) or (isbn and numbers[isbn] > 1):
            book["issues"].append("duplicate")
        book["complete"] = not CORE.intersection(book["issues"])
    return dict(items=items, complete=sum(b["complete"] for b in items),
                counts=dict(Counter(issue for book in items for issue in book["issues"])))
