import json
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Timer

from calibre_sync import BookFolderInUse, sync_request
from metadata import extract

UI = Path(__file__).resolve().parent / "calibre-ui"
ASSETS = {
    "/": ("index.html", "text/html"),
    "/index.html": ("index.html", "text/html"),
    "/style.css": ("style.css", "text/css"),
    "/script.js": ("script.js", "text/javascript"),
    "/logo.png": ("../graphics/logo.png", "image/png"),
    "/favicon.ico": ("../graphics/logo.png", "image/png"),
}
INPUTS = ("lc-url", "lc-html", "gr-url", "gr-html")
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
            "default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
        )
        self.end_headers()
        self.wfile.write(body)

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
        if self.path not in ("/api/extract", "/api/calibre/read", "/api/calibre/save"):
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
            if self.path != "/api/extract":
                data = sync_request(payload, save=self.path.endswith("/save"))
                self.send_json(200, data)
                return
            if any(not isinstance(payload.get(key), str) for key in INPUTS):
                raise ValueError("Brakuje pól formularza.")
            fields, warning = extract(*(payload[key] for key in INPUTS))
        except (json.JSONDecodeError, UnicodeDecodeError):
            self.send_json(400, {"error": "Nie udało się odczytać danych formularza."})
        except BookFolderInUse as error:
            self.send_json(409, {"error": str(error), "code": "book_folder_in_use"})
        except ValueError as error:
            self.send_json(400, {"error": str(error)})
        except Exception:
            self.log_error("Błąd parsera metadanych")
            self.send_json(500, {"error": "Nie udało się przeanalizować HTML."})
        else:
            self.send_json(200, {"fields": fields, "warning": warning})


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

