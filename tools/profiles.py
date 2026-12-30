"""Local source profiles shared across application ports."""
import json
from uuid import uuid4

from tools.activity import LOCK

SPECIAL = {"isbn", "url", "goodreads", "asin"}
FIELDS = {"Tytuł", "Tytuł oryginału", "Autorzy", "Tagi", "Seria", "Numer tomu", "Uniwersum",
          "Liczba stron", "Wydawca", "Data wydania", "Język", "Opis"} | SPECIAL


def validate(data):
    items = data.get("items")
    if not isinstance(items, list) or len(items) > 200:
        raise ValueError("Niepoprawna lista profili.")
    ids = {"default", "pl", "en"}
    names = set()
    for item in items:
        if not isinstance(item, dict):
            raise ValueError("Niepoprawny profil.")
        key, name, rules = (item.get(k) for k in ("id", "name", "rules"))
        if not isinstance(key, str) or not key or key in ids or len(key) > 64:
            raise ValueError("Niepoprawny identyfikator profilu.")
        if not isinstance(name, str) or not name.strip() or len(name) > 80 or name.casefold() in names:
            raise ValueError("Podaj unikalną nazwę profilu.")
        ids.add(key)
        names.add(name.casefold())
        if not isinstance(rules, dict) or not rules or not rules.keys() <= FIELDS:
            raise ValueError("Wybierz pola profilu.")
        for field, mode in rules.items():
            allowed = {"lc", "gr", "lc-gr", "gr-lc"}
            if field in ("Uniwersum", "url"):
                allowed = {"lc"}
            elif field in ("Tagi", "goodreads", "asin"):
                allowed = {"gr"}
            elif field == "Tytuł oryginału":
                allowed |= {"gr-title", "lc-gr-title"}
            if not isinstance(mode, str) or mode not in allowed:
                raise ValueError("Nieobsługiwane źródło pola.")
    if not isinstance(data.get("active"), str) or data["active"] not in ids:
        raise ValueError("Nieznany profil.")


def profiles(directory, payload):
    path = directory / "profiles.json"
    with LOCK:
        current = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {
            "items": [], "active": "default", "revision": ""}
        validate(current)
        if not payload:
            return current
        validate(payload)
        if current["revision"] != payload.get("revision"):
            raise ValueError("Profile zmieniono w innej karcie. Odśwież stronę.")
        saved = dict(items=payload["items"], active=payload["active"], revision=uuid4().hex)
        directory.mkdir(parents=True, exist_ok=True)
        tmp = path.with_suffix(".tmp")
        tmp.write_text(json.dumps(saved, ensure_ascii=False, indent=2), encoding="utf-8")
        tmp.replace(path)
        return saved
