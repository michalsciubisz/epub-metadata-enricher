import base64
import binascii
import hashlib
import json
import re
import shutil
import subprocess
from datetime import date
from pathlib import Path
from threading import RLock
from xml.etree import ElementTree as ET

from tools.metadata import description_text, publication_month

NS = {"opf": "http://www.idpf.org/2007/opf", "dc": "http://purl.org/dc/elements/1.1/"}
OPF = "{" + NS["opf"] + "}"
STANDARD = {
    "Tytuł": "title", "Autorzy": "authors", "Tagi": "tags", "Seria": "series",
    "Numer tomu": "series_index", "Wydawca": "publisher", "Data wydania": "pubdate",
    "Język": "languages", "Ids": "identifiers", "Opis": "comments",
}
CUSTOM = {"Tytuł oryginału": "#originaltitle", "Uniwersum": "#universe", "Liczba stron": "#pages"}
LANGUAGES = {
    "polish": "pl", "english": "en", "german": "de", "french": "fr",
    "spanish": "es", "italian": "it", "ukrainian": "uk", "russian": "ru",
}
MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split()
SAVE_LOCK = RLock()
MAX_COVER_BYTES = 10 * 1024 * 1024
JPEG_HEADER = bytes.fromhex("ff d8 ff")


class BookFolderInUse(ValueError):
    pass


def run_calibre(program, args, data=None, *, timeout=30):
    executable = shutil.which(program)
    if not executable:
        raise ValueError(f"Dodaj folder z {program} do PATH i uruchom aplikację ponownie.")
    try:
        result = subprocess.run(
            [executable, *args], input=data, capture_output=True, timeout=timeout, check=False,
        )
    except subprocess.TimeoutExpired as error:
        raise ValueError("Calibre nie odpowiedziało. Wczytaj dane ponownie i sprawdź stan zapisu.") from error
    if result.returncode:
        message = result.stderr.decode("utf-8", errors="replace").strip()
        if "[WinError 32]" in message:
            raise BookFolderInUse(
                "Windows blokuje folder książki. Zamknij jego podgląd lub używający go program, "
                "a następnie kliknij „Wczytaj z Calibre” przed ponowieniem zapisu. "
                "Aby zapisać tylko pozostałe pola, odznacz Tytuł i Autorzy."
            )
        if "Another calibre program" in message or "CALIBRE_LIBRARY_BUSY" in message:
            raise ValueError("Zamknij Calibre i ponów operację. Otwarty Calibre blokuje bezpośredni dostęp do biblioteki.")
        raise ValueError(message or "Calibre odrzuciło operację.")
    return result.stdout


def calibre(command, library, *args):
    return run_calibre("calibredb", [command, "--with-library", str(library), *args])


# Run with Calibre's Python and use the same process lock as calibredb.
WRITE_FIELDS = """
def write_fields():
    import base64
    import json
    import sys
    from io import BytesIO

    from calibre.ebooks.metadata.book.base import field_from_string
    from calibre.library import db
    from PIL import Image, ImageOps
    from calibre.utils.lock import singleinstance

    request = json.load(sys.stdin.buffer)
    if not singleinstance("db"):
        raise SystemExit("CALIBRE_LIBRARY_BUSY")
    library = db(request["library"])
    try:
        cache = library.new_api
        book_id = request["id"]
        with cache.write_lock:
            if not cache.has_id(book_id) or cache.field_for("uuid", book_id) != request["uuid"]:
                raise SystemExit("UUID Calibre does not match the reviewed book.")
            cover = base64.b64decode(request["cover"]) if request["cover"] else None
            if cover:
                try:
                    with Image.open(BytesIO(cover)) as image:
                        if image.format not in ("JPEG", "WEBP") or not (0 < image.width * image.height <= 40_000_000):
                            raise ValueError()
                        image.load()
                        if image.format == "WEBP":
                            frame = ImageOps.exif_transpose(image).convert("RGBA")
                            background = Image.new("RGB", frame.size, "white")
                            background.paste(frame, mask=frame.getchannel("A"))
                            for quality, subsampling in ((95, 0), (90, 2), (80, 2), (65, 2)):
                                output = BytesIO()
                                background.save(output, "JPEG", quality=quality, subsampling=subsampling,
                                                icc_profile=frame.info.get("icc_profile"))
                                if output.tell() <= request["max_cover_bytes"]:
                                    cover = output.getvalue()
                                    break
                            else:
                                raise SystemExit("Okładka po konwersji do JPG przekracza 10 MiB.")
                except (OSError, ValueError, Image.DecompressionBombError):
                    raise SystemExit("Nieprawidłowy JPG lub WebP albo rozdzielczość większa niż 40 megapikseli.")
            changes = []
            for field, raw in request["fields"].items():
                if field == "series_index":
                    value = float(raw)
                else:
                    value = field_from_string(field, raw, cache.field_metadata[field])
                changes.append((field, value))
            # Run path-changing operations before unrelated fields and set the series index last.
            order = {"title": 0, "authors": 0, "series": 1, "series_index": 3}
            for field, value in sorted(changes, key=lambda change: order.get(change[0], 2)):
                cache.set_field(field, {book_id: value})
            if cover:
                if request["keep_size"]:
                    # This isolated calibre-debug process exits after one book. Never persist tweaks.
                    from calibre.utils.config_base import tweaks
                    with Image.open(BytesIO(cover)) as final:
                        edge = max(final.size)
                    tweaks["maximum_cover_size"] = (edge, edge)
                cache.set_cover({book_id: cover})
            print(json.dumps({
                "path": cache.field_for("path", book_id),
                "cover": base64.b64encode(cache.cover(book_id)).decode("ascii") if cover else "",
            }))
    finally:
        library.close()

write_fields()
"""


def save_fields(library, book_id, uuid, changes, cover="", keep_size=False):
    payload = {"library": str(library), "id": int(book_id), "uuid": uuid,
               "fields": changes, "cover": cover, "keep_size": keep_size, "max_cover_bytes": MAX_COVER_BYTES}
    output = run_calibre("calibre-debug", ["-c", WRITE_FIELDS], json.dumps(payload).encode("utf-8"))
    return json.loads(output)


def cover_bytes(folder, package):
    reference = next((node for node in package.findall("opf:guide/opf:reference", NS)
                      if node.get("type") == "cover"), None)
    name = reference.get("href", "cover.jpg") if reference is not None else "cover.jpg"
    if not name or Path(name).name != name or Path(name).suffix.lower() not in (".jpg", ".jpeg"):
        return b""
    path = folder / name
    if path.is_file() and path.resolve().parent == folder and path.stat().st_size <= MAX_COVER_BYTES:
        data = path.read_bytes()
        if data.startswith(JPEG_HEADER):
            return data
    return b""


def replacement_cover(value):
    if not isinstance(value, str) or len(value) > 4 * ((MAX_COVER_BYTES + 2) // 3):
        raise ValueError("Okładka musi być plikiem JPG lub WebP o rozmiarze do 10 MiB.")
    try:
        data = base64.b64decode(value, validate=True)
    except (ValueError, binascii.Error) as error:
        raise ValueError("Nie udało się odczytać pliku okładki.") from error
    is_webp = data.startswith(b"RIFF") and data[8:12] == b"WEBP"
    if value and (len(data) > MAX_COVER_BYTES or not (data.startswith(JPEG_HEADER) or is_webp)):
        raise ValueError("Okładka musi być plikiem JPG lub WebP o rozmiarze do 10 MiB.")
    return value


def opf_metadata(xml):
    try:
        record = ET.fromstring(xml).find("opf:metadata", NS)
    except ET.ParseError as error:
        raise ValueError("Nie udało się odczytać XML pliku OPF.") from error
    if record is None:
        raise ValueError("Plik nie zawiera sekcji metadanych OPF.")
    return record


def identifiers(record):
    return {
        node.get(OPF + "scheme", node.get("scheme", "")).lower(): (node.text or "").strip()
        for node in record.findall("dc:identifier", NS)
    }


def current_record(path):
    if not isinstance(path, str) or not path.strip():
        raise ValueError("Podaj pełną ścieżkę do lokalnego folderu książki Calibre.")
    filepath = Path(path.strip().strip('"'))
    if not filepath.is_absolute() or filepath.drive.startswith("\\\\"):
        raise ValueError("Podaj pełną ścieżkę do lokalnego folderu książki Calibre.")
    if filepath.name.lower() != "metadata.opf":
        filepath = filepath / "metadata.opf"
    try:
        filepath = filepath.resolve(strict=True)
        if filepath.stat().st_size > 4 * 1024 * 1024:
            raise ValueError("Plik OPF przekracza 4 MiB.")
        opf = filepath.read_bytes()
        saved = identifiers(opf_metadata(opf))
    except OSError as error:
        raise ValueError("Nie można otworzyć pliku metadata.opf.") from error
    try:
        cover = cover_bytes(filepath.parent, ET.fromstring(opf))
    except OSError:
        cover = b""
    library = next((parent for parent in filepath.parents if (parent / "metadata.db").is_file()), None)
    if library is None or not re.fullmatch(r"[1-9][0-9]*", saved.get("calibre", "")) or not saved.get("uuid"):
        raise ValueError("OPF musi pochodzić z folderu książki w bibliotece Calibre.")
    book_id = saved["calibre"]
    rows = json.loads(calibre("list", library, "--for-machine", "--fields", "uuid",
                              "--search", f"id:{book_id}"))
    if not any(str(row.get("id")) == book_id and row.get("uuid") == saved["uuid"] for row in rows):
        raise ValueError("UUID książki w pliku OPF nie zgadza się z wpisem w Calibre.")
    return library, book_id, live_record(library, book_id, saved["uuid"]), cover


def live_record(library, book_id, uuid):
    record = opf_metadata(calibre("show_metadata", library, book_id, "--as-opf"))
    ET.SubElement(record, "{" + NS["dc"] + "}identifier", {OPF + "scheme": "uuid"}).text = uuid
    return record


def metadata_values(record):
    def texts(tag):
        return [(node.text or "").strip() for node in record.findall("dc:" + tag, NS)]

    def first(tag):
        return next(iter(texts(tag)), "")

    meta = {node.get("name"): node.get("content", "") for node in record.findall("opf:meta", NS)}
    ids = {key: value for key, value in identifiers(record).items() if key not in ("calibre", "uuid", "")}
    pubdate = first("date")
    language_names = {code: name.title() for name, code in LANGUAGES.items()}
    codes = {"pol": "pl", "eng": "en", "deu": "de", "fra": "fr", "spa": "es",
             "ita": "it", "ukr": "uk", "rus": "ru"}
    values = {
        "Tytuł": first("title"),
        "Autorzy": " & ".join((node.text or "").strip() for node in record.findall("dc:creator", NS)
                             if node.get(OPF + "role", "aut") == "aut"),
        "Seria": meta.get("calibre:series", ""), "Numer tomu": meta.get("calibre:series_index", ""),
        "Tagi": ", ".join(texts("subject")), "Wydawca": first("publisher"),
        "Data wydania": "" if pubdate.startswith("0101-") else pubdate.split("T", 1)[0],
        "Język": ", ".join(language_names.get(codes.get(code, code), code) for code in texts("language")),
        "Opis": description_text(first("description")), "Ids": ", ".join(f"{key}:{value}" for key, value in ids.items()),
    }
    for label, lookup in CUSTOM.items():
        raw = meta.get("calibre:user_metadata:" + lookup)
        if raw is not None:
            value = json.loads(raw).get("#value#")
            values[label] = ", ".join(map(str, value)) if isinstance(value, list) else (
                "" if value is None else str(value)
            )
    return values


def describe(book_id, record, cover=b""):
    values = metadata_values(record)
    # Compare the live state, including UUID, to the state reviewed in the browser.
    revision = hashlib.sha256(ET.tostring(record) + cover).hexdigest()
    return {"id": book_id, "uuid": identifiers(record).get("uuid"), "current": values, "revision": revision,
            "cover": base64.b64encode(cover).decode("ascii")}


def calibre_value(label, value):
    if label == "Data wydania":
        if re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", value):
            return date.fromisoformat(value).isoformat() + "T12:00:00+00:00"
        month = publication_month(value).split()
        if len(month) == 2:
            return date(int(month[1]), MONTHS.index(month[0]) + 1, 1).isoformat() + "T12:00:00+00:00"
        raise ValueError("Podaj datę w formacie RRRR-MM-DD lub np. Nov 2017.")
    if label == "Język":
        codes = [LANGUAGES.get(part.strip().lower(), part.strip().lower()) for part in value.split(",")]
        if not all(re.fullmatch(r"[a-z]{2,3}", code) for code in codes):
            raise ValueError("Podaj język po angielsku lub użyj kodu ISO, np. pl.")
        return ",".join(codes)
    if label == "Numer tomu" and not re.fullmatch(r"[0-9]+(?:\.[0-9]+)?", value):
        raise ValueError("Numer tomu musi być liczbą, np. 6 lub 6.5.")
    if label == "Liczba stron" and not re.fullmatch(r"[1-9][0-9]*", value):
        raise ValueError("Liczba stron musi być dodatnią liczbą całkowitą.")
    if label == "Ids" and not all(re.fullmatch(r"[\w.-]+:.+", part.strip()) for part in value.split(",")):
        raise ValueError("Identyfikatory podaj w formacie klucz:wartość.")
    return value


def combine_values(label, before, proposal, mode):
    if mode == "replace" or not before:
        return proposal
    if mode != "merge":
        raise ValueError("Nieznany sposób łączenia danych.")
    values = {}
    for part in (before + "," + proposal).split(","):
        part = part.strip()
        if not part:
            continue
        key = (part.partition(":")[0] if label == "Ids" else part).strip().casefold()
        if label == "Ids" and key in values and values[key].partition(":")[2] != part.partition(":")[2]:
            raise ValueError(f"Konflikt identyfikatora {key}. Wybierz wartość przed zapisem.")
        values.setdefault(key, part)
    return ", ".join(values.values())


def sync_request(payload, save=False, archive=None):
    path = payload.get("path")
    with SAVE_LOCK:
        if not save:
            _, book_id, record, cover = current_record(path)
            return describe(book_id, record, cover)
        library, book_id, record, cover = current_record(path)
        state = describe(book_id, record, cover)
        if payload.get("revision") != state["revision"]:
            raise ValueError("Metadane w Calibre zmieniły się. Wczytaj je ponownie przed zapisem.")
        proposed = payload.get("fields")
        if not isinstance(proposed, dict):
            raise ValueError("Brakuje pól do zapisu.")
        modes = payload.get("modes", {})
        if not isinstance(modes, dict):
            raise ValueError("Nieprawidłowe tryby zapisu.")
        changes = {}
        applied = []
        for label, value in proposed.items():
            field = STANDARD.get(label) or CUSTOM.get(label)
            if not field or label not in state["current"] or not isinstance(value, str):
                raise ValueError("Pole nie jest dostępne w bibliotece: " + label)
            value = value.strip()
            if label in ("Ids", "Tagi") and value:
                value = combine_values(label, state["current"][label], value, modes.get(label, "merge"))
            compared = " ".join(value.split()) if label == "Opis" else value
            if value and compared != state["current"][label]:
                changes[field] = calibre_value(label, value)
                applied.append(label)
        if "Numer tomu" in applied and not (proposed.get("Seria", "").strip() or state["current"]["Seria"]):
            raise ValueError("Aby zapisać numer tomu, książka musi mieć serię.")
        replacement = replacement_cover(payload.get("cover", ""))
        saved_folder = None
        if changes or replacement:
            if replacement and payload.get("archive") and archive is not None:
                archive.mkdir(parents=True, exist_ok=True)
                data = base64.b64decode(replacement)
                suffix = "jpg" if data.startswith(JPEG_HEADER) else "webp"
                (archive / f"{hashlib.sha256(data).hexdigest()}.{suffix}").write_bytes(data)
            saved = save_fields(library, book_id, identifiers(record)["uuid"], changes, replacement,
                                keep_size=payload.get("keep_size") is True)
            saved_folder = str(library / saved["path"])
            if replacement:
                cover = base64.b64decode(saved["cover"], validate=True)
                applied.append("cover")
        updated = live_record(library, book_id, identifiers(record)["uuid"])
        result = {**describe(book_id, updated, cover), "applied": applied, "folder": saved_folder}
        if archive is not None and applied:
            from tools.activity import record_change
            try:
                record_change(archive.parent, state, result)
            except OSError:
                result["history_error"] = True
        return result

