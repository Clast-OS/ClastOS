from __future__ import annotations

import json
import logging
from pathlib import Path

from services.frontmatter import as_list, split_frontmatter

from .paths import library_roots

logger = logging.getLogger(__name__)


def list_sops() -> list[dict]:
    rows: dict[str, dict] = {}
    for scope, root in library_roots():
        if not root.exists():
            continue
        scoped: dict[str, dict] = {}
        for path in sorted(root.glob("*.sop.json")):
            row = _load_json(path)
            if row:
                scoped.setdefault(row["id"], row)
        for path in sorted(root.glob("*.sop.md")):
            row = _load_md(path)
            if row:
                scoped.setdefault(row["id"], row)
        if scope == "project":
            rows.update(scoped)
        else:
            for key, row in scoped.items():
                rows.setdefault(key, row)
    return [rows[key] for key in sorted(rows)]


def resolve_sop(command: str) -> dict | None:
    wanted = _key(command)
    for sop in list_sops():
        keys = [_key(sop.get("id")), *[_key(a) for a in sop.get("aliases", [])]]
        if wanted in keys:
            return sop
    return None


def _load_json(path: Path) -> dict | None:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as e:
        logger.warning("Malformed SOP file %s: %s", path, e)
        return None
    return {**data, "path": str(path)}


def _load_md(path: Path) -> dict | None:
    try:
        text = path.read_text(encoding="utf-8")
    except OSError as exc:
        logger.warning("Unreadable SOP file %s: %s", path, exc)
        return None
    meta, body = split_frontmatter(text)
    sop_id = meta.get("id") or path.name[: -len(".sop.md")]
    return {
        "id": sop_id,
        "aliases": as_list(meta.get("aliases")),
        "intent": meta.get("intent") or "",
        "allowed_nodes": as_list(meta.get("allowed_nodes")),
        "allowed_skills": as_list(meta.get("allowed_skills")),
        "notes": body.strip(),
        "format": "md",
        "path": str(path),
    }


def _key(value) -> str:
    return str(value or "").strip().lower().lstrip("/")
