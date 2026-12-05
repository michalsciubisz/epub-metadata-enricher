import json
from pathlib import Path
from tempfile import NamedTemporaryFile


def read_library_root(settings_file, default):
    try:
        data = json.loads(settings_file.read_text(encoding="utf-8"))
        root = data["library_root"]
        if not isinstance(root, str) or not Path(root).is_absolute():
            raise ValueError()
        return Path(root)
    except FileNotFoundError:
        return default
    except (OSError, ValueError, KeyError, TypeError) as error:
        raise ValueError("Nie można odczytać zapisanej ścieżki biblioteki.") from error


def save_library_root(settings_file, value):
    if not isinstance(value, str) or not value.strip():
        raise ValueError("Podaj pełną ścieżkę folderu biblioteki.")
    path = Path(value.strip().strip('"'))
    if not path.is_absolute():
        raise ValueError("Podaj pełną ścieżkę folderu biblioteki.")
    try:
        root = path.resolve(strict=True)
        if not root.is_dir():
            raise ValueError("Ścieżka biblioteki musi wskazywać folder.")
    except (OSError, RuntimeError) as error:
        raise ValueError("Nie można otworzyć wskazanego folderu biblioteki.") from error

    temporary = None
    try:
        with NamedTemporaryFile(mode="w", encoding="utf-8", dir=settings_file.parent,
                                prefix=settings_file.name + ".", delete=False) as stream:
            temporary = Path(stream.name)
            json.dump({"library_root": str(root)}, stream, ensure_ascii=False, indent=2)
            stream.write("\n")
        temporary.replace(settings_file)
    except OSError as error:
        raise ValueError("Nie udało się zapisać ustawień biblioteki.") from error
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)
    return root
