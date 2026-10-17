from __future__ import annotations

import json
import os
import time
import uuid
from typing import Any, Optional

from .paths import profile_path

SECRET_KEYS = {"api_key", "oauth_access_token", "oauth_refresh_token"}


def _read() -> list[dict[str, Any]]:
    path = profile_path()
    if not path.exists():
        return []
    return json.loads(path.read_text() or "[]")


def _write(items: list[dict[str, Any]]) -> None:
    # Plaintext secret store (see paths.agent_db_path docstring for the
    # split-brain note): at minimum keep it owner-readable only.
    path = profile_path()
    path.write_text(json.dumps(items, indent=2, sort_keys=True))
    try:
        os.chmod(path, 0o600)
    except OSError:
        pass


def sanitize(item: dict[str, Any]) -> dict[str, Any]:
    clean = {k: v for k, v in item.items() if k not in SECRET_KEYS}
    clean["has_secret"] = any(item.get(key) for key in SECRET_KEYS)
    return clean


def all_profiles() -> list[dict[str, Any]]:
    return [sanitize(item) for item in _read()]


def get_profile(profile_id: str) -> dict[str, Any]:
    for item in _read():
        if item["id"] == profile_id:
            return item
    raise KeyError(profile_id)


def upsert_profile(payload: dict[str, Any], profile_id: Optional[str] = None) -> dict[str, Any]:
    items = _read()
    existing = next((row for row in items if row["id"] == profile_id), {}) if profile_id else {}
    item = {**existing, "id": profile_id or str(uuid.uuid4()), "updated_at": time.time(), **payload}
    items = [row for row in items if row["id"] != item["id"]]
    if item.get("is_default"):
        items = [{**row, "is_default": False} for row in items]
    items.append(item)
    _write(items)
    return sanitize(item)


def delete_profile(profile_id: str) -> None:
    _write([row for row in _read() if row["id"] != profile_id])


def get_default_profile() -> dict[str, Any] | None:
    """Return the raw (secret-bearing) default profile, or None if none configured."""
    items = _read()
    for item in items:
        if item.get("is_default"):
            return dict(item)
    if items:
        return dict(items[0])
    return None
