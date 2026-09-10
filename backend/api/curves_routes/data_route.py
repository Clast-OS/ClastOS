from __future__ import annotations

from typing import Any
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query

from api.curve_models import CurveDataResponse, CurveMetadataResponse, WellDepthRangeResponse
from services.curve_data import get_curve_data_by_id, get_well_depth_range
from services.curve_metadata import get_curves_for_well

from .db import run_locked_db

router = APIRouter(tags=["curves"])


@router.get("/curves", response_model=list[CurveMetadataResponse])
def get_curves(well_id: UUID) -> list[CurveMetadataResponse]:
    try:
        return run_locked_db(get_curves_for_well, str(well_id))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.get("/curve-data/{curve_id}", response_model=CurveDataResponse)
def get_curve_data(
    curve_id: UUID,
    depth_from: float = Query(default=None),
    depth_to: float = Query(default=None),
    max_points: int = Query(default=10000, ge=1, le=50000),
) -> CurveDataResponse:
    try:
        return run_locked_db(
            get_curve_data_by_id, str(curve_id), depth_from, depth_to, max_points
        )
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Curve not found.")
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.get("/wells/{well_id}/depth-range", response_model=WellDepthRangeResponse)
def get_well_depth_range_route(well_id: UUID) -> WellDepthRangeResponse:
    try:
        return run_locked_db(get_well_depth_range, str(well_id))
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Well not found.")
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
