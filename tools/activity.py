"""Local history and appearance preferences, independent of the HTTP port."""
from datetime import datetime
import base64
import json
import re
from threading import Lock
from uuid import uuid4

LOCK = Lock()


def preferences(directory, data=None):
    path = directory / "appearance.json"
    with LOCK:
        if data is not None:
            prefs = {"layout": data.get("layout"), "language": data.get("language"),
                     "theme": data.get("theme")}
            if (prefs["layout"] not in ("auto", "workspace", "studio", "flow")
                    or prefs["language"] not in ("pl", "en") or prefs["theme"] not in ("light", "dark")):
                raise ValueError("Nieprawidłowy wygląd.")
            directory.mkdir(exist_ok=True, parents=True)
            tmp = path.with_suffix(".tmp")
            tmp.write_text(json.dumps(prefs), encoding="utf-8")
            tmp.replace(path)
        return json.loads(path.read_text(encoding="utf-8")) if path.is_file() else {}


def record_change(directory, before, after):
    directory.mkdir(exist_ok=True, parents=True)
    key = uuid4().hex
    applied = after["applied"]
    entry = dict(key=key, time=datetime.now().isoformat(timespec="seconds"), uuid=after["uuid"],
                 folder=after["folder"], title=after["current"]["Tytuł"], applied=applied,
                 old={k: before["current"][k] for k in applied if k != "cover"},
                 new={k: after["current"][k] for k in applied if k != "cover"})
    if "cover" in applied and before["cover"]:
        (directory / (key + ".jpg")).write_bytes(base64.b64decode(before["cover"]))
    with LOCK, (directory / "history.jsonl").open("a", encoding="utf-8") as file:
        file.write(json.dumps(entry, ensure_ascii=False) + "\n")


def history(directory, key=None):
    if key is not None:
        if not isinstance(key, str) or not re.fullmatch("[0-9a-f]{32}", key):
            raise ValueError("Nieznany wpis historii.")
        file = directory / (key + ".jpg")
        return {"cover": base64.b64encode(file.read_bytes()).decode() if file.is_file() else ""}
    path = directory / "history.jsonl"
    with LOCK:
        lines = path.read_text(encoding="utf-8").splitlines() if path.exists() else []
    return {"changes": [json.loads(line) for line in reversed(lines[-200:])]}
