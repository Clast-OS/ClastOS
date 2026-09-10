from __future__ import annotations

import json
from typing import Optional

from fastapi import APIRouter, HTTPException, Query

from database.connection import get_db
from database.connection_project import get_active_project
from services.histogram_data import get_histogram_data

router = APIRouter(prefix="/histogram", tags=["histogram"])
# Legacy aliases for the pre-prefix URL space (e.g. GET /histogram/data).
# The renderer still calls these; new clients should use the prefixed routes.
# Hidden from OpenAPI; remove once the frontend migrates.
legacy_router = APIRouter(include_in_schema=False)


def _get_connection():
    active_project = get_active_project()
    if not active_project.get("project_id") or not active_project.get("project_path"):
        raise HTTPException(status_code=400, detail="No project is open.")
    return get_db.get_connection()


def _parse_filters(raw_filters: Optional[str]) -> list[dict]:
    if not raw_filters:
        return []
    try:
        return json.loads(raw_filters)
    except json.JSONDecodeError as exc:
        raise HTTPException(status_code=400, detail="Invalid filters JSON") from exc


@router.get("/data")
@legacy_router.get("/histogram/data")
def histogram_data(
    well_ids: str = Query(...),
    curve: str = Query(...),
    dataset_ids: Optional[str] = Query(None),
    filters: Optional[str] = Query(None),
    depth_from: Optional[float] = Query(None),
    depth_to: Optional[float] = Query(None),
    zone_dataset_name: Optional[str] = Query(None),
    zone_names: Optional[str] = Query(None),
    bins: int = Query(default=50, ge=1, le=200),
    x_min: Optional[float] = Query(None),
    x_max: Optional[float] = Query(None),
    x_log: bool = Query(default=False),
    group_mode: str = Query(default="well"),
    normalize: str = Query(default="count"),
) -> dict:
    with get_db.locked_connection() as _:
        try:
            return get_histogram_data(
                _get_connection(),
                [item for item in well_ids.split(",") if item],
                curve,
                _parse_filters(filters),
                [item for item in (dataset_ids or "").split(",") if item],
                depth_from,
                depth_to,
                zone_dataset_name,
                [item for item in (zone_names or "").split(",") if item],
                bins,
                x_min,
                x_max,
                x_log,
                group_mode,
                normalize,
            )
        except HTTPException:
            raise
        except Exception as exc:
            raise HTTPException(status_code=500, detail=str(exc)) from exc
