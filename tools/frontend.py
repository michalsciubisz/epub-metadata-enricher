"""Assemble the shared UI shell from trusted project files for HTTP and file previews."""
from pathlib import Path
import re

UI = Path(__file__).resolve().parents[1] / "calibre-ui"
VIEW = re.compile(r"<!-- view: ([a-z-]+) -->")


def index_html():
    def include(match):
        return (UI / "views" / (match[1] + ".html")).read_text(encoding="utf-8").rstrip()

    return VIEW.sub(include, (UI / "index.html").read_text(encoding="utf-8"))


def frontend_assets():
    assets = {
        "/logo.png": ("../graphics/logo.png", "image/png"),
        "/favicon.ico": ("../graphics/logo.png", "image/png"),
    }
    for extension, mime in (("js", "text/javascript"), ("css", "text/css")):
        for directory in (UI, UI / extension):
            for path in directory.glob("*." + extension):
                name = path.relative_to(UI).as_posix()
                assets["/" + name] = (name, mime)
    return assets
