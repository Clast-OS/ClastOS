"""Shared helpers for thin plot routes (crossplot, histogram, ...)."""
from __future__ import annotations

import json
from typing import Optional

from fastapi import HTTPException

from database.connection import get_db
from database.connection_project import get_active_project


def require_project_connection():
    """Return the project DB connection or raise 400 when none is open."""
    active_project = get_active_project()
    if not active_project.get("project_id") or not active_project.get("project_path"):
        raise HTTPException(status_code=400, detail="No project is open.")
    return get_db.get_connection()


def parse_json_filters(raw_filters: Optional[str]) -> list[dict]:
    """Parse the ?filters= JSON query param (empty string means no filters)."""
    if not raw_filters:
        return []
    try:
        return json.loads(raw_filters)
    except json.JSONDecodeError as exc:
        raise HTTPException(status_code=400, detail="Invalid filters JSON") from exc
