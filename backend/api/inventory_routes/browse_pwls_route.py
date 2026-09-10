from __future__ import annotations

from typing import Any

from api.errors import server_error
from fastapi import APIRouter, HTTPException, Query

from services.browse_pwls import browse_pwls
from .db import run_locked_db

router = APIRouter()


@router.get("/pwls/browse")
def browse_pwls_route(
    parent: str | None = Query(default=None, description="Parent PWLS property name."),
    search: str | None = Query(default=None, description="Case-insensitive filter"),
    limit: int = Query(default=500, ge=1, le=5000),
) -> dict[str, Any]:
    try:
        return run_locked_db(browse_pwls, parent, search, limit)
    except Exception as exc:
        raise server_error(exc) from exc
