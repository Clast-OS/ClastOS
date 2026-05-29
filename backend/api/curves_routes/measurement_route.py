from __future__ import annotations

from typing import Any
from uuid import UUID

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from services.curve_measurement_patch import patch_curve_measurement
from services.measurement_vocabulary import get_measurement_vocabulary

from .db import run_locked_db

router = APIRouter(tags=["curves"])


class MeasurementPatch(BaseModel):
    measurement: str | None


@router.patch("/curves/{curve_id}/measurement")
def patch_curve_measurement_route(
    curve_id: UUID, req: MeasurementPatch
) -> dict[str, Any]:
    try:
        return run_locked_db(patch_curve_measurement, str(curve_id), req.measurement)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Curve not found.")
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.get("/measurements")
def list_measurements() -> list[dict[str, Any]]:
    try:
        return run_locked_db(get_measurement_vocabulary)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
