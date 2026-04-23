"""Curves API — thin routes only."""
from __future__ import annotations
from typing import Any, Dict, List, Optional
from uuid import UUID
from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel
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
        return _db(get_curve_data_by_id, str(curve_id), depth_from, depth_to, max_points)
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
class MeasurementPatch(BaseModel):
    """Payload for curve measurement edits from the curve-properties panel."""

    measurement: Optional[str]  # null clears the override (reverts to inferred)


def _patch_curve_measurement(
    conn, curve_id: str, measurement: Optional[str]
) -> Dict[str, Any]:
    row = conn.execute(
        "SELECT curve_id, curve_name, measurement FROM curves WHERE curve_id = ?",
        [curve_id],
    ).fetchone()
    if not row:
        raise FileNotFoundError(f"curve {curve_id}")
    _curve_id, curve_name, prior_measurement = row
    # DuckDB rewrites UPDATE as DELETE+INSERT internally; FK references from
    # curve_data cause a spurious constraint error even though curve_id is
    # unchanged. Disable FK checks for the measurement-only update.
    conn.execute("SET enable_foreign_keys = false")
    try:
        if measurement is None:
            conn.execute(
                "UPDATE curves SET measurement = NULL, measurement_source = NULL WHERE curve_id = ?",
                [curve_id],
            )
            source = None
        else:
            conn.execute(
                "UPDATE curves SET measurement = ?, measurement_source = 'user' WHERE curve_id = ?",
                [measurement, curve_id],
            )
            source = "user"
    finally:
        conn.execute("SET enable_foreign_keys = true")

    # Layer 4 — feed the correction log + smart alias learner.
    try:
        import uuid as _uuid
        conn.execute(
            """
            INSERT INTO correction_log (
                id, scope, entity_id, original_type, corrected_type, corrected_by
            ) VALUES (?, 'curve_measurement', ?, ?, ?, 'user')
            """,
            [str(_uuid.uuid4()), curve_id, prior_measurement, measurement],
        )
    except Exception:
        pass
    if measurement and curve_name:
        try:
            from services.measurement_resolver import learn_alias
            learn_alias(
                conn,
                curve_name,
                measurement,
                dataset_type="las",
                added_by="user",
                source="user_correction",
            )
        except Exception:
            pass

    return {"curve_id": curve_id, "measurement": measurement, "measurement_source": source}


@router.patch("/curves/{curve_id}/measurement")
def patch_curve_measurement(curve_id: UUID, req: MeasurementPatch) -> Dict[str, Any]:
    try:
        return _db(_patch_curve_measurement, str(curve_id), req.measurement)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Curve not found.")
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.get("/measurements")
def list_measurements() -> List[Dict[str, Any]]:
    """Return the PWLS measurement vocabulary for UI selectors.

    Sourced from pwls_properties (synced from bundled snapshot at schema
    init). Falls back to the display-defaults seed when pwls_properties is
    empty so the editor always has something to show.
    """
    def fetch(conn):
        # Primary path: wired internal vocabulary joined to PWLS metadata.
        try:
            rows = conn.execute(
                """
                SELECT m.internal_code,
                       COALESCE(m.pwls_name, p.property_name) AS pwls_name,
                       m.pwls_guid,
                       m.canonical_unit,
                       p.description,
                       p.quantity_type
                FROM measurement_pwls_map m
                LEFT JOIN pwls_properties p ON p.property_name = m.pwls_name
                ORDER BY m.internal_code
                """
            ).fetchall()
            if rows:
                return [
                    {
                        "measurement": r[0],
                        "internal_code": r[0],
                        "pwls_name": r[1],
                        "display_name": r[1] or r[0],
                        "pwls_guid": r[2],
                        "unit": r[3],
                        "description": r[4],
                        "quantity": r[5],
                        "wired": True,
                    }
                    for r in rows
                ]
        except Exception:
            pass
        # Fallback: raw PWLS properties.
        rows = conn.execute(
            "SELECT quantity_type, property_name, base_unit FROM pwls_properties WHERE quantity_type IS NOT NULL ORDER BY property_name"
        ).fetchall()
        if not rows:
            rows = conn.execute(
                "SELECT quantity_type, display_name, unit_preferred FROM curve_display_defaults ORDER BY display_name"
            ).fetchall()
        return [
            {"measurement": r[0], "display_name": r[1], "unit": r[2], "wired": False}
            for r in rows
            if r[0]
        ]
    try:
        return _db(fetch)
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
