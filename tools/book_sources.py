from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from math import ceil
from threading import Lock
from time import monotonic
from http.client import HTTPException
from urllib.error import HTTPError
from urllib.parse import quote
from urllib.request import HTTPRedirectHandler, Request, build_opener

from tools.calibre_sync import sync_request
from tools.metadata import GOODREADS, LUBIMYCZYTAC, book_url, extract

MAX_HTML_BYTES = 32 * 1024 * 1024
GOODREADS_COOLDOWN_SECONDS = 60
MAX_BROWSER_HTML_BYTES = 4 * 1024 * 1024
goodreads_lock = Lock()
goodreads_retry_at = 0.0


class GoodreadsUnavailable(ValueError):
    def __init__(self, message, retry_after=0):
        super().__init__(message)
        self.retry_after = retry_after

    def details(self):
        return {"goodreads_error": str(self), "goodreads_retry_after": self.retry_after}


def retry_delay(header):
    if header:
        try:
            if header.isascii() and header.isdecimal():
                return max(GOODREADS_COOLDOWN_SECONDS, int(header))
            date = parsedate_to_datetime(header)
            if date.tzinfo is None:
                date = date.replace(tzinfo=timezone.utc)
            return max(GOODREADS_COOLDOWN_SECONDS, ceil((date - datetime.now(timezone.utc)).total_seconds()))
        except (ValueError, OverflowError):
            pass
    return GOODREADS_COOLDOWN_SECONDS


class BookRedirect(HTTPRedirectHandler):
    def __init__(self, source):
        self.source = source

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        url, _ = book_url(newurl, *self.source)
        if not url:
            raise ValueError(f"{self.source[2]}: nieprawidłowe przekierowanie.")
        return super().redirect_request(req, fp, code, msg, headers, quote(url, safe=":/%"))


def download_html(url, source):
    label = source[2]
    request = Request(quote(url, safe=":/%"), headers={
        "Accept": "text/html, application/xhtml+xml",
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
    })
    try:
        with build_opener(BookRedirect(source)).open(request, timeout=15) as response:
            if response.headers.get_content_type() not in ("text/html", "application/xhtml+xml"):
                raise ValueError(f"{label}: odpowiedź nie zawiera strony HTML.")
            html = response.read(MAX_HTML_BYTES + 1)
            if len(html) > MAX_HTML_BYTES:
                raise ValueError(f"{label}: strona HTML przekracza 32 MiB.")
            final_url = response.geturl()
    except HTTPError as error:
        if source == GOODREADS and error.code == 429:
            raise GoodreadsUnavailable(
                "Goodreads ograniczył liczbę zapytań (HTTP 429).",
                retry_delay(error.headers.get("Retry-After") if error.headers else None),
            ) from error
        raise ValueError(f"{label}: nie udało się pobrać strony (HTTP {error.code}).") from error
    except (OSError, HTTPException) as error:
        raise ValueError(f"{label}: nie udało się pobrać strony. Sprawdź połączenie i spróbuj ponownie.") from error
    return final_url, html


def download_goodreads(url):
    global goodreads_retry_at
    with goodreads_lock:
        remaining = ceil(goodreads_retry_at - monotonic())
        if remaining > 0:
            raise GoodreadsUnavailable("Pauza po ograniczeniu dostępu do Goodreads.", remaining)
        try:
            final_url, html = download_html(url, GOODREADS)
            if verification_screen(html):
                raise GoodreadsUnavailable(
                    "Goodreads zwrócił ekran weryfikacji zamiast strony książki.",
                    GOODREADS_COOLDOWN_SECONDS,
                )
        except GoodreadsUnavailable as error:
            goodreads_retry_at = monotonic() + error.retry_after
            raise
        except ValueError as error:
            raise GoodreadsUnavailable(str(error)) from error
        return final_url, html


def verification_screen(html):
    content = html.lower()
    return b"awswafcaptcha" in content or (
        b"not a robot" in content and b"javascript is disabled" in content
    )


def browser_pages(payload):
    pages = payload.get("browser_pages", {})
    if not isinstance(pages, dict):
        raise ValueError("Nieprawidłowe dane z otwartych kart.")
    for html in pages.values():
        if not isinstance(html, str):
            raise ValueError("Nieprawidłowe dane z otwartych kart.")
        if len(html.encode("utf-8", errors="replace")) > MAX_BROWSER_HTML_BYTES:
            raise ValueError("HTML otwartej karty przekracza 4 MiB.")
    return pages


def extract_request(payload):
    lc_input = payload.get("lc-url", "")
    gr_input = payload.get("gr-url", "")
    path = payload.get("path", "")
    if any(not isinstance(value, str) for value in (lc_input, gr_input, path)):
        raise ValueError("Brakuje pól formularza.")
    gr_url, _ = book_url(gr_input, *GOODREADS)
    lc_url, _ = book_url(lc_input, *LUBIMYCZYTAC)
    if not (gr_url or lc_url or path.strip()):
        raise ValueError("Podaj link do książki lub ścieżkę Calibre.")
    record = sync_request(payload) if path.strip() else None
    if not (gr_url or lc_url):
        return {"fields": {}, "record": record}
    pages = browser_pages(payload)
    goodreads_error = None
    try:
        gr_html = pages.get("gr", "") if gr_url else ""
        if gr_html:
            if verification_screen(gr_html.encode("utf-8", errors="replace")):
                raise GoodreadsUnavailable(
                    "Otwarta karta Goodreads wyświetla ekran weryfikacji. Ukończ weryfikację w tej karcie."
                )
        elif gr_url:
            gr_url, gr_html = download_goodreads(gr_url)
    except GoodreadsUnavailable as error:
        if not lc_url:
            raise
        goodreads_error = error
        gr_url, gr_html = "", ""

    lc_html = ""
    lc_error = ""
    if lc_url:
        lc_html = pages.get("lc")
        if not lc_html:
            try:
                lc_url, lc_html = download_html(lc_url, LUBIMYCZYTAC)
            except ValueError as error:
                if not gr_url:
                    raise
                lc_url, lc_error = "", str(error)
    fields, warning = extract(lc_url, lc_html, gr_url, gr_html)
    if gr_url and not fields["source_titles"]["gr"]:
        goodreads_error = GoodreadsUnavailable(
            "Goodreads: pobrana strona nie zawiera rozpoznawalnych danych książki."
        )
        if not lc_url:
            raise goodreads_error
        fields, warning = extract(lc_url, lc_html, "", "")

    if lc_url and not fields["source_titles"]["lc"]:
        lc_error = "Lubimyczytać: pobrana strona nie zawiera danych książki."
        if not gr_url:
            raise ValueError(lc_error)
        fields, warning = extract("", "", gr_url, gr_html)
    if lc_error:
        warning = (lc_error + " " + warning).strip()
    return {
        "fields": fields, "warning": warning, "record": record,
        "browser_sources": [key for key, title in fields["source_titles"].items() if title and pages.get(key)],
        **(goodreads_error.details() if goodreads_error else {}),
    }
