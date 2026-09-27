from __future__ import annotations

import json
import os
from pathlib import Path

from database.connection_project import get_active_project

INTENT_DIRNAME = "Intents"
INTENT_SUFFIX = ".intent.json"
ACTIVE_FILENAME = "active_intent.json"


def _package_dir() -> Path:
    return Path(__file__).resolve().parent


def seed_intents_path() -> Path:
    raw = os.environ.get("CLASTOS_INTENT_LIBRARY")
    return Path(raw).expanduser() if raw else _package_dir() / "seed"


def project_intents_path() -> Path | None:
    path = get_active_project().get("project_path")
    return (Path(path) / INTENT_DIRNAME) if path else None


def library_roots() -> list[tuple[str, Path]]:
    roots: list[tuple[str, Path]] = [("seed", seed_intents_path())]
    project = project_intents_path()
    if project is not None:
        roots.append(("project", project))
    return roots


def active_intent_path() -> Path | None:
    """Where the project's chosen intent id is remembered.

    Lives under project ``metadata/`` rather than in ``Intents/`` so it is
    never globbed as an intent document, and so it needs no schema migration.
    """
    path = get_active_project().get("project_path")
    return (Path(path) / "metadata" / ACTIVE_FILENAME) if path else None


def read_active_intent_id() -> str | None:
    path = active_intent_path()
    if path is None or not path.is_file():
        return None
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    value = data.get("intent_id")
    return value if isinstance(value, str) and value else None


def write_active_intent_id(intent_id: str | None) -> str | None:
    path = active_intent_path()
    if path is None:
        return None
    path.parent.mkdir(parents=True, exist_ok=True)
    if intent_id is None:
        path.unlink(missing_ok=True)
        return None
    path.write_text(json.dumps({"intent_id": intent_id}, indent=2), encoding="utf-8")
    return intent_id
