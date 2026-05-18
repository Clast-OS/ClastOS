from __future__ import annotations

import json
import logging
from pathlib import Path

from .paths import sop_root

logger = logging.getLogger(__name__)


def list_sops() -> list[dict]:
    root = sop_root()
    if root is None or not root.exists():
        return []
    rows = [_load(path) for path in sorted(root.glob("*.sop.json"))]
    return [row for row in rows if row]


def resolve_sop(command: str) -> dict | None:
    wanted = _key(command)
    for sop in list_sops():
        keys = [_key(sop.get("id")), *[_key(a) for a in sop.get("aliases", [])]]
        if wanted in keys:
            return sop
    return None


def _load(path: Path) -> dict | None:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as e:
        logger.warning("Malformed SOP file %s: %s", path, e)
        return None
    return {**data, "path": str(path)}


def _key(value) -> str:
    return str(value or "").strip().lower().lstrip("/")
