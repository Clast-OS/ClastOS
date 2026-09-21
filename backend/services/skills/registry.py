from __future__ import annotations

import logging
from pathlib import Path

from .paths import SKILL_SUFFIX, library_roots
from services.frontmatter import as_list, split_frontmatter

logger = logging.getLogger(__name__)


def list_skills() -> list[dict]:
    rows: dict[str, dict] = {}
    for scope, root in library_roots():
        if not root.exists():
            continue
        for path in sorted(root.glob(f"*{SKILL_SUFFIX}")):
            row = _load(path, scope)
            if row:
                rows[row["id"]] = row
    return [rows[key] for key in sorted(rows)]


def get_skill(skill_id: str) -> dict | None:
    wanted = str(skill_id or "").strip().lower()
    for item in list_skills():
        if item["id"].lower() == wanted:
            return item
    return None


def _load(path: Path, scope: str) -> dict | None:
    try:
        text = path.read_text(encoding="utf-8")
    except OSError as exc:
        logger.warning("Unreadable skill file %s: %s", path, exc)
        return None
    meta, body = split_frontmatter(text)
    skill_id = meta.get("id") or path.name[: -len(SKILL_SUFFIX)]
    return {
        "id": skill_id,
        "name": meta.get("name") or skill_id,
        "track": meta.get("track") or "general",
        "needs": as_list(meta.get("needs")),
        "skip_when": meta.get("skip_when") or "",
        "uses_tools": as_list(meta.get("uses_tools")),
        "next": as_list(meta.get("next")),
        "body": body.strip(),
        "scope": scope,
        "path": str(path),
    }
