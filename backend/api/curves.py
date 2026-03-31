"""Curves API — thin routes only."""
from __future__ import annotations
from typing import Any, Dict, List
from uuid import UUID
from fastapi import APIRouter, HTTPException, Query
from services.curve_metadata import get_curves_for_well
from services.curve_data import get_curve_data_by_id, get_well_depth_range as get_well_depth_range_svc
from services.curve_service import get_display_defaults_service, get_auto_layout_service, get_pwls_status_service, sync_pwls_service, set_active_project_from_path
from api.curve_models import CurveMetadataResponse, CurveDataResponse, WellDepthRangeResponse, SetActiveProjectRequest, CurveDisplayDefaultsRequest, PwlsStatusResponse, PwlsSyncResponse
from database.connection import get_db
import os
router = APIRouter(tags=["curves"])
def _db(fn, *a, **kw):
    with get_db.locked_connection() as _:
        return fn(get_db.get_connection(), *a, **kw)
@router.get("/curves", response_model=list[CurveMetadataResponse])
def get_curves(well_id: UUID) -> List[CurveMetadataResponse]:
    try:
        return _db(get_curves_for_well, str(well_id))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
@router.get("/curve-data/{curve_id}", response_model=CurveDataResponse)
def get_curve_data(curve_id: UUID, depth_from: float = Query(default=None), depth_to: float = Query(default=None), max_points: int = Query(default=10000, ge=1, le=50000)) -> CurveDataResponse:
    try:
        return get_curve_data_by_id(get_db.get_connection(), str(curve_id), depth_from, depth_to, max_points)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Curve not found.")
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
@router.get("/wells/{well_id}/depth-range", response_model=WellDepthRangeResponse)
def get_well_depth_range(well_id: UUID) -> WellDepthRangeResponse:
    try:
        return _db(get_well_depth_range_svc, str(well_id))
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Well not found.")
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
@router.post("/curves/display-defaults")
def post_curve_display_defaults(req: CurveDisplayDefaultsRequest) -> Dict[str, Any]:
    try:
        return _db(get_display_defaults_service, req.curve_name, req.existing_colors)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
@router.get("/wells/{well_id}/auto-layout")
def get_well_auto_layout(well_id: UUID) -> Dict[str, Any]:
    try:
        return _db(get_auto_layout_service, str(well_id))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
@router.get("/admin/pwls-status", response_model=PwlsStatusResponse)
def get_admin_pwls_status() -> PwlsStatusResponse:
    try:
        with get_db.locked_connection() as conn:
            return PwlsStatusResponse(**get_pwls_status_service(conn))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
@router.post("/admin/pwls-sync", response_model=PwlsSyncResponse)
def post_admin_pwls_sync() -> PwlsSyncResponse:
    try:
        with get_db.locked_connection() as conn:
            return PwlsSyncResponse(**sync_pwls_service(conn))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
if os.getenv("CLASTOS_ENV") == "development":
    @router.post("/dev/set-active-project")
    def dev_set_active_project(req: SetActiveProjectRequest) -> dict[str, str]:
        try:
            pid, pname = set_active_project_from_path(req.project_path)
            return {"status": "success", "project_id": pid, "project_name": pname, "project_path": req.project_path}
        except FileNotFoundError:
            raise HTTPException(status_code=404, detail=str(FileNotFoundError))
        except Exception as exc:
            raise HTTPException(status_code=500, detail=str(exc)) from exc
