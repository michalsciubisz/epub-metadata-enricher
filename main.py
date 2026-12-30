import json
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Timer

from tools.book_sources import GoodreadsUnavailable, extract_request
from tools.calibre_sync import BookFolderInUse, sync_request
from tools.library_report import DEFAULT_FIELD, LIBRARY_ROOT, library_report, synchronize_opf

from tools.frontend import UI, frontend_assets, index_html
from tools.profiles import profiles
from tools.activity import preferences, history
from tools.library_audit import cover_limit, library_thumbnail
from tools.library_settings import read_library_root, save_library_root

SETTINGS_FILE = UI.parent / ".metadata-filler-settings.json"
LOCAL = UI.parent / ".studio"
ASSETS = frontend_assets()
MAX_BYTES = 32 * 1024 * 1024


class Handler(BaseHTTPRequestHandler):
    def send_content(self, status, content_type, body):
        self.send_response(status)
        self.send_header("Content-Type", content_type if content_type.startswith("image/") else content_type + "; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header(
            "Content-Security-Policy",
            "default-src 'self'; img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
        )
        try:
            self.end_headers()
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionAbortedError, ConnectionResetError):
            self.close_connection = True

    def send_json(self, status, data):
        self.send_content(status, "application/json", json.dumps(data).encode("utf-8"))

    def is_local(self):
        host = f"127.0.0.1:{self.server.server_port}"
        return self.headers.get("Host") == host and self.headers.get(
            "Origin", f"http://{host}"
        ) == f"http://{host}"

    def do_GET(self):
        if not self.is_local():
            self.send_error(403)
            return
        if self.path == "/api/calibre/settings":
            try:
                root = read_library_root(SETTINGS_FILE, LIBRARY_ROOT)
            except ValueError as error:
                self.send_json(400, {"error": str(error)})
            else:
                self.send_json(200, {"library_root": str(root)})
            return
        if self.path in ("/", "/index.html"):
            self.send_content(200, "text/html", index_html().encode("utf-8"))
            return
        asset = ASSETS.get(self.path)
        if asset is None:
            self.send_error(404)
            return
        name, content_type = asset
        self.send_content(200, content_type, (UI / name).read_bytes())

    def do_POST(self):
        if not self.is_local():
            self.send_error(403)
            return
        if self.path not in (
            "/api/calibre/profiles", "/api/calibre/preferences", "/api/calibre/thumbnail", "/api/calibre/history",
            "/api/extract", "/api/calibre/read", "/api/calibre/save",
            "/api/calibre/report", "/api/calibre/report-sync", "/api/calibre/settings",
        ):
            self.send_error(404)
            return
        if self.headers.get_content_type() != "application/json":
            self.send_json(415, {"error": "Oczekiwano danych w formacie JSON."})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            length = 0
        if not 0 < length <= MAX_BYTES:
            self.send_json(413, {"error": "Dane muszą mieć od 1 bajtu do 32 MiB."})
            return
        try:
            payload = json.loads(self.rfile.read(length))
            if not isinstance(payload, dict):
                raise ValueError("Brakuje pól formularza.")
            if self.path == "/api/calibre/profiles":
                self.send_json(200, profiles(LOCAL, payload))
                return
            if self.path == "/api/calibre/preferences":
                self.send_json(200, {"appearance": preferences(LOCAL, payload.get("appearance")),
                                     "limit": cover_limit()})
                return
            if self.path == "/api/calibre/history":
                self.send_json(200, history(LOCAL, payload.get("key")))
                return
            if self.path == "/api/calibre/thumbnail":
                root = read_library_root(SETTINGS_FILE, LIBRARY_ROOT)
                self.send_content(200, "image/jpeg", library_thumbnail(root, payload.get("folder")))
                return
            if self.path == "/api/calibre/settings":
                root = save_library_root(SETTINGS_FILE, payload.get("library_root"))
                self.send_json(200, {"library_root": str(root)})
                return
            if self.path in ("/api/calibre/report", "/api/calibre/report-sync"):
                root = read_library_root(SETTINGS_FILE, LIBRARY_ROOT)
                field = payload.get("field", DEFAULT_FIELD)
                if self.path.endswith("/report-sync"):
                    if payload.get("library_root") != str(root):
                        raise ValueError("Ścieżka biblioteki się zmieniła. Odśwież raport przed synchronizacją.")
                    report = synchronize_opf(root, field)
                else:
                    report = library_report(root, field)
                self.send_json(200, {**report, "library_root": str(root)})
                return
            if self.path != "/api/extract":
                data = sync_request(payload, save=self.path.endswith("/save"), archive=LOCAL / "originals")
                self.send_json(200, data)
                return
            data = extract_request(payload)
        except (json.JSONDecodeError, UnicodeDecodeError):
            self.send_json(400, {"error": "Nie udało się odczytać danych formularza."})
        except BookFolderInUse as error:
            self.send_json(409, {"error": str(error), "code": "book_folder_in_use"})
        except GoodreadsUnavailable as error:
            self.send_json(429 if error.retry_after else 400, {"error": str(error), **error.details()})
        except ValueError as error:
            self.send_json(400, {"error": str(error)})
        except Exception:
            self.log_error("Błąd operacji %s", self.path)
            self.send_json(500, {"error": "Nie udało się wykonać operacji. Sprawdź dostęp do plików."})
        else:
            self.send_json(200, data)


def main():
    with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server:
        url = f"http://127.0.0.1:{server.server_port}/"
        print(f"Metadane do Calibre: {url}\nZakończ działanie przez Ctrl+C.", flush=True)
        opener = Timer(0, webbrowser.open, args=(url,))
        opener.daemon = True
        opener.start()
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()

