from __future__ import annotations

from typing import Any
from uuid import UUID

from fastapi import APIRouter, HTTPException

from api.curve_models import CurveDisplayDefaultsRequest, PwlsStatusResponse, PwlsSyncResponse
from services.curve_service import (
    get_auto_layout_service,
    get_display_defaults_service,
    get_pwls_status_service,
    sync_pwls_service,
)

from .db import run_locked_db

router = APIRouter(tags=["curves"])


@router.post("/curves/display-defaults")
def post_curve_display_defaults(req: CurveDisplayDefaultsRequest) -> dict[str, Any]:
    try:
        return run_locked_db(get_display_defaults_service, req.curve_name, req.existing_colors)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.get("/wells/{well_id}/auto-layout")
def get_well_auto_layout(well_id: UUID) -> dict[str, Any]:
    try:
        return run_locked_db(get_auto_layout_service, str(well_id))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.get("/admin/pwls-status", response_model=PwlsStatusResponse)
def get_admin_pwls_status() -> PwlsStatusResponse:
    try:
        return PwlsStatusResponse(**run_locked_db(get_pwls_status_service))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.post("/admin/pwls-sync", response_model=PwlsSyncResponse)
def post_admin_pwls_sync() -> PwlsSyncResponse:
    try:
        return PwlsSyncResponse(**run_locked_db(sync_pwls_service))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
