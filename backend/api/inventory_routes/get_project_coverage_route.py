from __future__ import annotations

from typing import Any, Optional

from api.errors import server_error
from fastapi import APIRouter, HTTPException, Query

from services.project_coverage import get_project_coverage
from .db import run_locked_db

router = APIRouter()


@router.get("/project/coverage")
def get_project_coverage_route(well_id: Optional[str] = Query(default=None)) -> dict[str, Any]:
    try:
        return run_locked_db(get_project_coverage, well_id)
    except Exception as exc:
        raise server_error(exc) from exc
