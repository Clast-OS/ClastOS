import json
from typing import Optional

from fastapi import APIRouter, HTTPException, Query

from api.crossplot_models import ResolveCurveRequest, TrendlineClassicalRequest, TrendlineMLRequest
from database.connection import get_db
from database.connection_project import get_active_project
from services import crossplot_service

router = APIRouter(prefix="/crossplot", tags=["crossplot"])
# Legacy aliases for the pre-prefix URL space (e.g. GET /crossplot/data).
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
@legacy_router.get("/crossplot/data")
def get_crossplot_data(well_ids: str = Query(...), dataset_ids: Optional[str] = Query(None), x_curve: str = Query(...), y_curve: str = Query(...), color_curve: Optional[str] = Query(None), depth_from: Optional[float] = Query(None), depth_to: Optional[float] = Query(None), zone_dataset_name: Optional[str] = Query(None), zone_names: Optional[str] = Query(None), filters: Optional[str] = Query(None)) -> dict:
    with get_db.locked_connection() as _:
        try:
            return crossplot_service.get_crossplot_data(_get_connection(), [item for item in well_ids.split(",") if item], x_curve, y_curve, color_curve, _parse_filters(filters), [item for item in (dataset_ids or "").split(",") if item], depth_from, depth_to, zone_dataset_name, [item for item in (zone_names or "").split(",") if item])
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        except Exception as exc:
            raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.get("/mineral-lines")
@legacy_router.get("/crossplot/mineral-lines")
def get_crossplot_mineral_lines(x_curve: str = Query(...), y_curve: str = Query(...)) -> dict:
    with get_db.locked_connection() as _:
        try:
            return crossplot_service.get_mineral_lines(_get_connection(), x_curve, y_curve)
        except Exception as exc:
            raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.post("/resolve-curve")
@legacy_router.post("/crossplot/resolve-curve")
def resolve_curve(request: ResolveCurveRequest) -> dict:
    with get_db.locked_connection() as _:
        try:
            return crossplot_service.resolve_curve(_get_connection(), request.term, request.well_ids, request.dataset_ids)
        except Exception as exc:
            raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.post("/trendline/classical")
@legacy_router.post("/crossplot/trendline/classical")
def trendline_classical(request: TrendlineClassicalRequest) -> dict:
    with get_db.locked_connection() as _:
        try:
            return crossplot_service.fit_classical_trendline(_get_connection(), request.well_ids, request.dataset_ids, request.x_curve, request.y_curve, request.trendline_type, request.filters, request.apply_to, request.depths, request.zone_dataset_name, request.zone_names, request.degree or 1, request.confidence_interval, request.equation)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        except Exception as exc:
            raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.post("/trendline/ml")
@legacy_router.post("/crossplot/trendline/ml")
def trendline_ml(request: TrendlineMLRequest) -> dict:
    with get_db.locked_connection() as _:
        try:
            return crossplot_service.fit_ml_trendline(_get_connection(), request.well_ids, request.dataset_ids, request.x_curve, request.y_curve, request.filters, request.apply_to, request.depths, request.zone_dataset_name, request.zone_names, request.algorithm, request.hyperparameters, request.cv_folds if request.cross_validate else 1, request.save_as_workflow_node)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        except Exception as exc:
            raise HTTPException(status_code=500, detail=str(exc)) from exc
