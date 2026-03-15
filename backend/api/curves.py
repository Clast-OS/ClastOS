from __future__ import annotations

import os
from typing import Any, Dict, List, Optional, Set, Tuple
from uuid import UUID

import duckdb
from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel

from database.connection import get_active_project, get_db, set_active_project
from database.color_engine import get_auto_layout, get_display_defaults
from database.pwls_sync import get_pwls_status, sync_pwls_in_background, sync_pwls_properties

router = APIRouter(tags=["curves"])


class CurveMetadataResponse(BaseModel):
    curve_id: str
    curve_name: str
    curve_name_original: Optional[str]
    unit: str
    curve_type: str
    depth_from: float
    depth_to: float
    point_count: int
    min_value: Optional[float]
    max_value: Optional[float]
    mean_value: Optional[float]
    depth_type: str
    dataset_name: str
    pwls_property_id: Optional[str]
    quantity_type: Optional[str]
    display_defaults: Dict[str, Any]


class CurveDataResponse(BaseModel):
    curve_id: str
    curve_name: str
    unit: str
    depth_from: float
    depth_to: float
    depth: list[float]
    value: List[Optional[float]]
    quality_flags: List[int]
    point_count: int
    min_value: Optional[float]
    max_value: Optional[float]
    null_count: int
    sampled: bool
    sample_ratio: float


class WellDepthRangeResponse(BaseModel):
    well_id: str
    well_name: str
    depth_from: float
    depth_to: float
    unit_system: str
    primary_curve_count: int


class SetActiveProjectRequest(BaseModel):
    project_path: str


class CurveDisplayDefaultsRequest(BaseModel):
    curve_name: str
    existing_colors: List[str] = []


class PwlsStatusResponse(BaseModel):
    properties_count: int
    last_synced: Optional[str]
    aliases_count: int
    display_defaults_count: int


class PwlsSyncResponse(PwlsStatusResponse):
    synced: int
    failed: bool
    error: Optional[str]


def _get_connection() -> duckdb.DuckDBPyConnection:
    active_project = get_active_project()
    if not active_project.get("project_id") or not active_project.get("project_path"):
        raise HTTPException(status_code=400, detail="No project is open.")
    return get_db.get_connection()


def _set_active_project_from_path(project_path: str) -> tuple[str, str]:
    db_path = os.path.join(project_path, "project.duckdb")
    if not os.path.exists(db_path):
        raise HTTPException(status_code=404, detail="Project database not found.")

    with get_db.locked_connection() as _:
        get_db.initialize(db_path)
        conn = get_db.get_connection()
        project_row = conn.execute(
            "SELECT project_id, project_name FROM projects LIMIT 1",
        ).fetchone()

    if project_row is None:
        raise HTTPException(status_code=404, detail="Project metadata not found.")

    set_active_project(project_row[0], project_path, project_row[1])
    sync_pwls_in_background(conn)
    return project_row[0], project_row[1]


def _normalize_curve_values(
    rows: List[Tuple[float, Optional[float], int]],
) -> Tuple[List[float], List[Optional[float]], List[int], int]:
    depths: List[float] = []
    values: List[Optional[float]] = []
    quality_flags: List[int] = []
    null_count = 0

    for depth, value, quality_flag in rows:
        depths.append(float(depth))
        quality_flags.append(int(quality_flag))
        if quality_flag == 3 or value is None:
            values.append(None)
            null_count += 1
        else:
            values.append(float(value))

    return depths, values, quality_flags, null_count


def _downsample_curve_rows(
    rows: List[Tuple[float, Optional[float], int]],
    max_points: int,
) -> List[Tuple[float, Optional[float], int]]:
    if len(rows) <= max_points:
        return rows

    bucket_count = max(1, max_points // 2)
    depth_min = rows[0][0]
    depth_max = rows[-1][0]
    depth_span = depth_max - depth_min

    if depth_span <= 0:
        return rows[:max_points]

    buckets: List[List[Tuple[float, Optional[float], int]]] = [[] for _ in range(bucket_count)]
    for row in rows:
        position = (row[0] - depth_min) / depth_span
        bucket_index = min(bucket_count - 1, int(position * bucket_count))
        buckets[bucket_index].append(row)

    sampled_rows: List[Tuple[float, Optional[float], int]] = []
    for bucket in buckets:
        if not bucket:
            continue

        valid_rows = [row for row in bucket if row[2] != 3 and row[1] is not None]
        if not valid_rows:
            sampled_rows.append(bucket[0])
            continue

        min_row = min(valid_rows, key=lambda row: float(row[1]))
        max_row = max(valid_rows, key=lambda row: float(row[1]))
        if min_row[0] <= max_row[0]:
            chosen_rows = [min_row] if min_row == max_row else [min_row, max_row]
        else:
            chosen_rows = [max_row] if min_row == max_row else [max_row, min_row]
        sampled_rows.extend(chosen_rows)

    sampled_rows.sort(key=lambda row: row[0])

    deduplicated_rows: List[Tuple[float, Optional[float], int]] = []
    seen_depths: Set[float] = set()
    for row in sampled_rows:
        if row[0] in seen_depths:
            continue
        deduplicated_rows.append(row)
        seen_depths.add(row[0])
        if len(deduplicated_rows) == max_points:
            break

    return deduplicated_rows


@router.get("/curves", response_model=list[CurveMetadataResponse])
def get_curves(well_id: UUID) -> List[CurveMetadataResponse]:
    try:
        with get_db.locked_connection() as _:
            conn = _get_connection()
            rows = conn.execute(
                """
                SELECT
                    c.curve_id,
                    c.curve_name,
                    c.curve_name_original,
                    c.unit,
                    c.curve_type,
                    c.depth_from,
                    c.depth_to,
                    c.point_count,
                    (SELECT MIN(value) FROM curve_data WHERE curve_id = c.curve_id AND quality_flag != 3) as min_val,
                    (SELECT MAX(value) FROM curve_data WHERE curve_id = c.curve_id AND quality_flag != 3) as max_val,
                    (SELECT AVG(value) FROM curve_data WHERE curve_id = c.curve_id AND quality_flag != 3) as mean_val,
                    d.depth_type,
                    d.dataset_name
                FROM curves c
                JOIN datasets d ON d.dataset_id = c.dataset_id
                WHERE d.well_id = ?
                AND c.is_active = TRUE
                AND d.is_active = TRUE
                AND c.point_count > 0
                ORDER BY c.curve_name
                """,
                [str(well_id)],
            ).fetchall()

            group_colors: Dict[str, List[str]] = {}
            curves: List[CurveMetadataResponse] = []
            for row in rows:
                initial_defaults = get_display_defaults(conn, row[1])
                overlay_group = initial_defaults["overlay_group"]
                existing_colors = group_colors.get(overlay_group, []) if overlay_group else []
                display_defaults = get_display_defaults(conn, row[1], existing_colors)
                if overlay_group:
                    group_colors.setdefault(overlay_group, []).append(display_defaults["color_hex"])

                curves.append(
                    CurveMetadataResponse(
                        curve_id=row[0],
                        curve_name=row[1],
                        curve_name_original=row[2],
                        unit=row[3],
                        curve_type=row[4],
                        depth_from=float(row[5]),
                        depth_to=float(row[6]),
                        point_count=int(row[7]),
                        min_value=float(row[8]) if row[8] is not None else None,
                        max_value=float(row[9]) if row[9] is not None else None,
                        mean_value=float(row[10]) if row[10] is not None else None,
                        depth_type=row[11],
                        dataset_name=row[12],
                        pwls_property_id=display_defaults["pwls_property_id"],
                        quantity_type=display_defaults["quantity_type"],
                        display_defaults=display_defaults,
                    )
                )

            return curves
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.get("/curve-data/{curve_id}", response_model=CurveDataResponse)
def get_curve_data(
    curve_id: UUID,
    depth_from: Optional[float] = Query(default=None),
    depth_to: Optional[float] = Query(default=None),
    max_points: int = Query(default=10000, ge=1, le=50000),
) -> CurveDataResponse:
    try:
        with get_db.locked_connection() as _:
            conn = _get_connection()

            curve_row = conn.execute(
                """
                SELECT
                    c.curve_id,
                    c.curve_name,
                    c.unit,
                    c.depth_from,
                    c.depth_to,
                    c.point_count,
                    c.min_value,
                    c.max_value
                FROM curves c
                WHERE c.curve_id = ?
                AND c.is_active = TRUE
                """,
                [str(curve_id)],
            ).fetchone()

            if curve_row is None:
                raise HTTPException(status_code=404, detail="Curve not found.")

            effective_depth_from = float(depth_from) if depth_from is not None else float(curve_row[3])
            effective_depth_to = float(depth_to) if depth_to is not None else float(curve_row[4])

            if effective_depth_from > effective_depth_to:
                raise HTTPException(status_code=400, detail="depth_from must be less than or equal to depth_to.")

            rows = conn.execute(
                """
                SELECT depth, value, quality_flag
                FROM curve_data
                WHERE curve_id = ?
                AND depth >= ?
                AND depth <= ?
                ORDER BY depth
                """,
                [str(curve_id), effective_depth_from, effective_depth_to],
            ).fetchall()

            total_point_count = len(rows)
            sampled = total_point_count > max_points
            sampled_rows = _downsample_curve_rows(rows, max_points) if sampled else rows
            depths, values, quality_flags, null_count = _normalize_curve_values(sampled_rows)

            sample_ratio = (
                float(total_point_count) / float(len(sampled_rows))
                if sampled and sampled_rows
                else 1.0
            )

            return CurveDataResponse(
                curve_id=curve_row[0],
                curve_name=curve_row[1],
                unit=curve_row[2],
                depth_from=effective_depth_from,
                depth_to=effective_depth_to,
                depth=depths,
                value=values,
                quality_flags=quality_flags,
                point_count=total_point_count,
                min_value=float(curve_row[6]) if curve_row[6] is not None else None,
                max_value=float(curve_row[7]) if curve_row[7] is not None else None,
                null_count=null_count,
                sampled=sampled,
                sample_ratio=sample_ratio,
            )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.get("/wells/{well_id}/depth-range", response_model=WellDepthRangeResponse)
def get_well_depth_range(well_id: UUID) -> WellDepthRangeResponse:
    try:
        with get_db.locked_connection() as _:
            conn = _get_connection()
            row = conn.execute(
                """
                SELECT
                    w.well_id,
                    w.well_name,
                    MIN(c.depth_from) AS depth_from,
                    MAX(c.depth_to) AS depth_to,
                    UPPER(p.unit_system) AS unit_system,
                    COUNT(DISTINCT c.curve_id) AS primary_curve_count
                FROM wells w
                JOIN projects p ON p.project_id = w.project_id
                JOIN datasets d ON d.well_id = w.well_id
                JOIN curves c ON c.dataset_id = d.dataset_id
                WHERE w.well_id = ?
                AND w.is_active = TRUE
                AND d.is_active = TRUE
                AND c.is_active = TRUE
                AND c.point_count > 0
                GROUP BY w.well_id, w.well_name, p.unit_system
                """,
                [str(well_id)],
            ).fetchone()

            if row is None:
                raise HTTPException(status_code=404, detail="Well not found.")

            return WellDepthRangeResponse(
                well_id=row[0],
                well_name=row[1],
                depth_from=float(row[2]),
                depth_to=float(row[3]),
                unit_system=row[4],
                primary_curve_count=int(row[5]),
            )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.post("/curves/display-defaults")
def post_curve_display_defaults(request: CurveDisplayDefaultsRequest) -> Dict[str, Any]:
    try:
        with get_db.locked_connection() as _:
            conn = _get_connection()
            return get_display_defaults(conn, request.curve_name, request.existing_colors)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.get("/wells/{well_id}/auto-layout")
def get_well_auto_layout(well_id: UUID) -> Dict[str, Any]:
    try:
        with get_db.locked_connection() as _:
            conn = _get_connection()
            return get_auto_layout(conn, str(well_id))
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.get("/admin/pwls-status", response_model=PwlsStatusResponse)
def get_admin_pwls_status() -> PwlsStatusResponse:
    try:
        with get_db.locked_connection() as conn:
            return PwlsStatusResponse(**get_pwls_status(conn))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.post("/admin/pwls-sync", response_model=PwlsSyncResponse)
def post_admin_pwls_sync() -> PwlsSyncResponse:
    try:
        with get_db.locked_connection() as conn:
            sync_result = sync_pwls_properties(conn)
            status = get_pwls_status(conn)
            return PwlsSyncResponse(**status, **sync_result)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


if os.getenv("CLASTOS_ENV") == "development":
    @router.post("/dev/set-active-project")
    def dev_set_active_project(request: SetActiveProjectRequest) -> dict[str, str]:
        try:
            project_id, project_name = _set_active_project_from_path(request.project_path)
            return {
                "status": "success",
                "project_id": project_id,
                "project_name": project_name,
                "project_path": request.project_path,
            }
        except HTTPException:
            raise
        except Exception as exc:
            raise HTTPException(status_code=500, detail=str(exc)) from exc
