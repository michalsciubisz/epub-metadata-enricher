import json
import re
from datetime import datetime, timezone
from urllib.parse import urlsplit, urlunsplit

from bs4 import BeautifulSoup


GOODREADS = ("goodreads.com", r"/book/show/([0-9]+)(?:[.\-][^/]+)?/?", "Goodreads")
LUBIMYCZYTAC = ("lubimyczytac.pl", r"/ksiazka/([0-9]+)(?:/[^/]+)?/?", "Lubimyczytać")


def book_url(value, domain, pattern, label):
    if not value.strip():
        return "", ""
    parts = urlsplit(value.strip())
    match = re.fullmatch(pattern, parts.path)
    if (parts.scheme not in ("http", "https")
            or parts.netloc.lower() not in (domain, "www." + domain)
            or not match):
        raise ValueError(f"Wklej adres strony książki z {label}.")
    path = parts.path.replace(",", "%2C").replace("|", "%7C")
    return urlunsplit(("https", parts.netloc.lower(), path, "", "")), match[1]


def text_value(node):
    if isinstance(node, str):
        node = BeautifulSoup(node, "html.parser")
    return node.get_text(" ", strip=True) if node else ""


def description_text(value):
    if not value:
        return ""
    description = BeautifulSoup(str(value), "html.parser")
    for block in description.find_all(["br", "p", "div", "li", "blockquote", "hr", "h1", "h2", "h3", "h4", "h5", "h6"]):
        block.insert_before(" ")
        block.insert_after(" ")
    return " ".join(description.get_text().split())


def structured_book(soup):
    for script in soup.select('script[type="application/ld+json"]'):
        try:
            data = json.loads(script.string or "")
        except ValueError:
            continue
        queue = data if isinstance(data, list) else [data]
        for item in queue:
            if isinstance(item, dict):
                if "Book" in (item.get("@type") or []):
                    return item
                if isinstance(item.get("@graph"), list):
                    queue.extend(item["@graph"])
    return {}


def valid_isbn(value):
    number = re.sub(r"[\s\-–]", "", str(value or "")).upper()
    if re.fullmatch(r"97[89][0-9]{10}", number):
        checksum = sum(int(digit) * (1 if index % 2 == 0 else 3)
                       for index, digit in enumerate(number))
        return number if checksum % 10 == 0 else ""
    if re.fullmatch(r"[0-9]{9}[0-9X]", number):
        checksum = sum((10 - index) * (10 if digit == "X" else int(digit))
                       for index, digit in enumerate(number))
        return number if checksum % 11 == 0 else ""
    return ""


def isbn_from(*values):
    numbers = {number for value in values if (number := valid_isbn(value))}
    for number in tuple(numbers):
        if len(number) == 10 and any(
            candidate.startswith("978" + number[:9]) for candidate in numbers
        ):
            numbers.remove(number)
    return next(iter(numbers)) if len(numbers) == 1 else ""


def names(value):
    entries = value if isinstance(value, list) else [value]
    return " & ".join(name for entry in entries if (
        name := text_value(entry.get("name") if isinstance(entry, dict) else entry)
    ))


def detail_values(terms):
    details = {}
    for term in terms:
        value = term.find_next_sibling()
        if value is not None and value.name == "dd":
            label = text_value(term).rstrip(":").strip().casefold()
            details.setdefault(label, []).append(text_value(value))
    return details


def lubimy_metadata(soup):
    book = structured_book(soup)
    details = detail_values((soup.select_one("#book-details") or soup).find_all("dt"))

    def field(label):
        return next(iter(details.get(label, [])), "")

    cycle = field("cykl") or text_value(soup.select_one('a[href^="/cykl/"]'))
    universe = field("seria") or text_value(soup.select_one('a[href^="/seria/"]'))
    page_text = field("liczba stron") or text_value(soup.select_one("span.book__pages"))
    pages = re.fullmatch(r"([0-9]+)(?:\s*str\.?)?", page_text, re.I)
    author_links = soup.select('a.author-chip, [itemprop="author"] a, a[itemprop="author"]')
    authors = " & ".join(dict.fromkeys(name for tag in author_links if (name := text_value(tag))))
    publisher = soup.select_one(
        '.book__txt a[href*="/wydawnictwo/"], a[href^="/wydawnictwo/"], '
        'a[href^="https://lubimyczytac.pl/wydawnictwo/"]'
    )
    volume = re.fullmatch(r"(.*?)\s*\(tom\s+([0-9]+(?:[.,][0-9]+)?)\)", cycle, re.I)
    edition_isbns = [value for label in ("isbn", "isbn-13", "isbn-10")
                     for value in details.get(label, [])]
    return {
        "isbn": isbn_from(*(edition_isbns or [book.get("isbn")])),
        "Tytuł": text_value(soup.select_one(".book__title, h1")) or text_value(book.get("name")),
        "Tytuł oryginału": field("tytuł oryginału"),
        "Autorzy": authors or names(book.get("author")),
        "Seria": volume[1] if volume else cycle,
        "Numer tomu": volume[2].replace(",", ".") if volume else "",
        "Uniwersum": universe,
        "Liczba stron": pages[1] if pages else "",
        "Wydawca": field("wydawnictwo") or text_value(publisher) or names(book.get("publisher")),
        "Data wydania": field("data wydania") or text_value(book.get("datePublished")),
        "Język": field("język") or text_value(book.get("inLanguage")),
        "Opis": description_text(soup.select_one("#book-description, .book__description"))
        or description_text(soup.select_one(".book-description, [itemprop=description]"))
        or description_text(book.get("description")),
    }


def publication_month(value):
    months = ("Jan", "Feb", "Mar", "Apr", "May", "Jun",
              "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")
    iso = re.fullmatch(r"([0-9]{4})-(0[1-9]|1[0-2])(?:-[0-9]{2})?", value)
    if iso:
        return f"{months[int(iso[2]) - 1]} {iso[1]}"
    date = re.fullmatch(r"([A-Za-z]+)(?:\s+[0-9]{1,2},)?\s+([0-9]{4})", value)
    if date and (month := date[1][:3].title()) in months:
        return f"{month} {date[2]}"
    return ""


def goodreads_metadata(soup, book_id):
    structured = structured_book(soup)
    script = soup.select_one("#__NEXT_DATA__")
    state = {}
    if script:
        try:
            state = json.loads(script.string or "{}").get("props", {}).get(
                "pageProps", {}).get("apolloState", {})
        except (ValueError, AttributeError):
            pass
    book = next((entry for entry in state.values()
                 if isinstance(entry, dict) and entry.get("__typename") == "Book"
                 and str(entry.get("legacyId")) == book_id), {})
    details = book.get("details") or {}
    rows = detail_values(soup.select(".DescListItem > dt"))

    def field(label):
        return next(iter(rows.get(label, [])), "")

    series_links = soup.select('[data-testid="bookSeries"], h3 a[href*="/series/"]')
    volume = next((match for tag in series_links if (
        match := re.fullmatch(r"(.+?)\s*#\s*([0-9]+(?:\.[0-9]+)?)", text_value(tag))
    )), None)
    authors = " & ".join(dict.fromkeys(name for tag in soup.select(
        ".ContributorLink__name"
    ) if (name := text_value(tag))))
    page_text = field("format") or text_value(soup.select_one('[data-testid="pagesFormat"]'))
    pages = re.search(r"\b([0-9]+(?:,[0-9]{3})*)\s+pages?\b", page_text, re.I)
    isbn_numbers = re.findall(r"(?<![0-9A-Za-z])(?:97[89][0-9]{10}|[0-9]{9}[0-9Xx])(?![0-9A-Za-z])",
                              field("isbn"))
    asin = (text_value(soup.select_one('.DescListItem [data-testid="asin"]'))
            or field("asin") or details.get("asin") or "").upper()
    edition_date, _, publisher = field("published").partition(" by ")
    genres = [
        text_value(tag) for tag in soup.select(
            ".BookPageMetadataSection__genreButton .Button__labelItem"
        )
    ] or [text_value(entry.get("genre", {}).get("name"))
          for entry in book.get("bookGenres") or []]
    published = text_value(structured.get("datePublished"))
    if details.get("publicationTime") is not None:
        try:
            published = datetime.fromtimestamp(
                int(details["publicationTime"]) / 1000, tz=timezone.utc
            ).date().isoformat()
        except (ValueError, TypeError, OverflowError, OSError):
            pass
    language = details.get("language") or {}
    published_on = publication_month(edition_date or published)
    return {
        "isbn": isbn_from(*isbn_numbers) or isbn_from(
            details.get("isbn13"), details.get("isbn"), structured.get("isbn")
        ),
        "asin": asin if re.fullmatch(r"[A-Z0-9]{10}", asin) else "",
        "Tytuł": text_value(soup.select_one('[data-testid="bookTitle"]'))
        or text_value(book.get("title")) or text_value(structured.get("name")),
        "Tytuł oryginału": field("original title"),
        "Autorzy": authors or names(structured.get("author")),
        "Seria": volume[1] if volume else "",
        "Numer tomu": volume[2] if volume else "",
        "Liczba stron": pages[1].replace(",", "") if pages else str(details.get("numPages") or ""),
        "Wydawca": publisher or text_value(details.get("publisher")) or names(structured.get("publisher")),
        "Published on": published_on,
        "Język": field("language") or text_value(language.get("name")) or text_value(structured.get("inLanguage")),
        "Opis": description_text(soup.select_one('[data-testid="description"] .Formatted'))
        or description_text(soup.select_one(".DetailsLayoutRightParagraph .Formatted"))
        or description_text(book.get("description")) or description_text(structured.get("description")),
        "Tagi": ", ".join(dict.fromkeys(genre.lower() for genre in genres if genre)),
    }


def normalized_language(language):
    return {
        "polski": "Polish", "pl": "Polish", "pol": "Polish",
        "angielski": "English", "en": "English", "eng": "English",
        "niemiecki": "German", "de": "German", "deu": "German",
        "francuski": "French", "fr": "French", "fra": "French",
        "hiszpański": "Spanish", "es": "Spanish", "spa": "Spanish",
        "włoski": "Italian", "it": "Italian", "ita": "Italian",
        "ukraiński": "Ukrainian", "uk": "Ukrainian", "ukr": "Ukrainian",
        "rosyjski": "Russian", "ru": "Russian", "rus": "Russian",
    }.get(language.casefold(), language)


def extract(lubimy_url, lubimy_html, goodreads_url, goodreads_html):
    lc_url, _ = book_url(lubimy_url, *LUBIMYCZYTAC)
    gr_url, gr_id = book_url(goodreads_url, *GOODREADS)
    if not any((lc_url, gr_url, lubimy_html.strip(), goodreads_html.strip())):
        raise ValueError("Wklej co najmniej jeden adres lub fragment HTML.")
    lc = lubimy_metadata(BeautifulSoup(lubimy_html, "html.parser"))
    gr = goodreads_metadata(BeautifulSoup(goodreads_html, "html.parser"), gr_id)
    use_lubimy = bool(lc_url or lubimy_html.strip())
    edition = lc if use_lubimy else gr
    isbn = edition["isbn"]
    identifiers = []
    if isbn:
        identifiers.append(f"isbn:{isbn}")
    if lc_url:
        identifiers.append(f"url:{lc_url}")
    if gr_url:
        identifiers.append(f"goodreads:{gr_id}")
    if gr["asin"] and (not use_lubimy or (isbn and isbn == gr["isbn"])):
        identifiers.append(f'asin:{gr["asin"]}')
    fields = {"Ids": ", ".join(identifiers), "Tagi": gr["Tagi"]}
    fields.update({key: value for key, value in edition.items() if key not in ("isbn", "asin", "Tagi")})
    for key in ("Opis", "Tytuł oryginału"):
        fields[key] = fields[key] or gr[key]
    fields["source_titles"] = {"lc": lc["Tytuł"], "gr": gr["Tytuł"]}
    fields["Język"] = normalized_language(fields["Język"])
    for book in (lc, gr):
        book["Język"] = normalized_language(book["Język"])
    source = "Lubimyczytać" if use_lubimy else "Goodreads"
    warning = "" if isbn else f"{source} — brak jednoznacznego, poprawnego ISBN."
    if lc["Tytuł"] and gr["Tytuł"]:
        def normalize(value):
            return " ".join(value.casefold().split())

        check = ("Autorzy", "Numer tomu", "Język", "Wydawca", "isbn")
        conflicts = [key for key in check if lc[key] and gr[key] and normalize(lc[key]) != normalize(gr[key])]
        if normalize(gr["Tytuł"]) not in {normalize(lc["Tytuł"]), normalize(lc["Tytuł oryginału"])}:
            conflicts.insert(0, "Tytuł")
        if conflicts:
            warning = ("Sprawdź zgodność wydań. Różnice w polach " + ", ".join(conflicts) + ". " + warning).strip()
            fields["conflicts"] = conflicts
    fields["editions"] = {key: book for key, book in (("lc", lc), ("gr", gr)) if book["Tytuł"]}
    return fields, warning

