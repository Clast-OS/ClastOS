"""Discovery for inventory intents.

Same contract as skills and user nodes: a seed library ships with the app, a
project folder overrides it by id, and everything stays a plain JSON file the
user can read, diff, and copy with the project. No database table, because an
intent is authored content rather than project data.
"""
from __future__ import annotations

import json
import logging
from pathlib import Path
from typing import Any

from .models import IntentSpec, parse_intent
from .paths import INTENT_SUFFIX, library_roots, project_intents_path

logger = logging.getLogger(__name__)


def list_intents() -> list[dict[str, Any]]:
    """Every discovered intent, project scope winning over seed on id match."""
    rows: dict[str, dict[str, Any]] = {}
    for scope, root in library_roots():
        if not root.exists():
            continue
        scoped: dict[str, dict[str, Any]] = {}
        for path in sorted(root.glob(f"*{INTENT_SUFFIX}")):
            row = _load(path, scope)
            if row is not None:
                scoped.setdefault(row["id"], row)
        if scope == "project":
            rows.update(scoped)
        else:
            for key, row in scoped.items():
                rows.setdefault(key, row)
    return [rows[key] for key in sorted(rows)]


def get_intent(intent_id: str) -> dict[str, Any] | None:
    wanted = str(intent_id or "").strip().lower()
    for row in list_intents():
        if row["id"].lower() == wanted:
            return row
    return None


def get_intent_spec(intent_id: str) -> IntentSpec | None:
    row = get_intent(intent_id)
    return IntentSpec.model_validate(row["spec"]) if row else None


def intent_summaries() -> list[dict[str, Any]]:
    """Compact list shape for the Inventory tab and `list_intents`."""
    return [
        {
            "id": row["id"],
            "name": row["name"],
            "description": row["description"],
            "action": row["action"],
            "on_shortfall": row["on_shortfall"],
            "scope": row["spec"].scope.model_dump(),
            "target_summary": _target_summary(row["spec"]),
            "source_summary": _source_summary(row["spec"]),
            "scope_origin": row["scope"],
            "path": row["path"],
        }
        for row in list_intents()
    ]


def list_invalid_intents() -> list[dict[str, str]]:
    """Malformed documents, surfaced so a typo is never silently invisible."""
    problems: list[dict[str, str]] = []
    for scope, root in library_roots():
        if not root.exists():
            continue
        for path in sorted(root.glob(f"*{INTENT_SUFFIX}")):
            row = _load(path, scope)
            if row is None:
                problems.append({"path": str(path), "scope": scope})
    return problems


def save_intent(spec: IntentSpec) -> dict[str, Any]:
    """Write an intent into the active project's Intents folder."""
    root = project_intents_path()
    if root is None:
        raise ValueError("Open a project before saving an inventory intent.")
    root.mkdir(parents=True, exist_ok=True)
    path = root / f"{spec.id}{INTENT_SUFFIX}"
    payload = spec.model_dump(mode="json")
    path.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return {"id": spec.id, "path": str(path), "scope": "project"}


def _target_summary(spec: IntentSpec) -> list[dict[str, Any]]:
    return [
        {"kind": target.kind, "codes": list(target.codes), "match": target.match,
         "label": target.label or ", ".join(target.codes)}
        for target in spec.targets
    ]


def _source_summary(spec: IntentSpec) -> dict[str, Any]:
    return {
        "root": spec.sources.root,
        "asset_kinds": list(spec.sources.asset_kinds),
        "extensions": list(spec.sources.extensions),
        "exclude_extensions": list(spec.sources.exclude_extensions),
    }


def _load(path: Path, scope: str) -> dict[str, Any] | None:
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        logger.warning("Unreadable intent file %s: %s", path, exc)
        return None
    if not isinstance(raw, dict):
        logger.warning("Intent file %s is not a JSON object", path)
        return None
    try:
        spec = parse_intent(raw)
    except ValueError as exc:
        logger.warning("Invalid intent file %s: %s", path, exc)
        return None
    return {
        "id": spec.id,
        "name": spec.name,
        "description": spec.description,
        "action": spec.action,
        "on_shortfall": spec.on_shortfall,
        "spec": spec,
        "scope": scope,
        "path": str(path),
    }
