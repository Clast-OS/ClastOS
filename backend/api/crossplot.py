from __future__ import annotations

import json
import math
import os
from dataclasses import dataclass
from typing import Any, Dict, List, Optional, Tuple
from uuid import UUID, uuid4

import duckdb
import numpy as np
from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field

from database.connection import get_active_project, get_db
from database.color_engine import get_display_defaults

router = APIRouter(tags=["crossplot"])


@dataclass
class CurveMatch:
    curve_id: str
    curve_name: str
    curve_name_original: Optional[str]
    unit: str
    point_count: int
    dataset_id: str
    pwls_property_id: Optional[str]
    pwls_property_name: Optional[str]
    quantity_type: Optional[str]
    resolved_via: str


class ResolveCurveRequest(BaseModel):
    well_ids: list[str]
    term: str


class TrendlineClassicalRequest(BaseModel):
    well_ids: list[str]
    x_curve: str
    y_curve: str
    trendline_type: str
    degree: Optional[int] = None
    filters: list[dict] = Field(default_factory=list)
    apply_to: str = 'all'
    depths: Optional[list[str]] = None
    confidence_interval: float = 0.0
    equation: Optional[str] = None


class TrendlineMLRequest(BaseModel):
    well_ids: list[str]
    x_curve: str
    y_curve: str
    filters: list[dict] = Field(default_factory=list)
    apply_to: str = 'all'
    depths: Optional[list[str]] = None
    algorithm: str
    hyperparameters: dict = Field(default_factory=dict)
    cross_validate: bool = True
    cv_folds: int = 5
    save_as_workflow_node: bool = False


WELL_PALETTE = [
    "#10B981",
    "#3B82F6",
    "#F59E0B",
    "#EF4444",
    "#8B5CF6",
    "#06B6D4",
    "#EC4899",
    "#84CC16",
]


def _get_connection() -> duckdb.DuckDBPyConnection:
    active_project = get_active_project()
    if not active_project.get("project_id") or not active_project.get("project_path"):
        raise HTTPException(status_code=400, detail="No project is open.")
    return get_db.get_connection()


def _parse_csv_list(value: Optional[str]) -> list[str]:
    if not value:
        return []
    return [item.strip() for item in value.split(',') if item.strip()]


def _is_uuid(value: str) -> bool:
    try:
        UUID(value)
        return True
    except (ValueError, TypeError):
        return False


def _apply_dataset_filter_sql(dataset_ids: list[str]) -> tuple[str, list[Any]]:
    if not dataset_ids:
        return "", []
    placeholders = ",".join(["?"] * len(dataset_ids))
    return f" AND c.dataset_id IN ({placeholders})", dataset_ids


def _query_curve_matches(
    conn: duckdb.DuckDBPyConnection,
    well_id: str,
    dataset_ids: list[str],
    condition_sql: str,
    params: list[Any],
    resolved_via: str,
) -> list[CurveMatch]:
    dataset_filter_sql, dataset_params = _apply_dataset_filter_sql(dataset_ids)
    sql = f"""
        SELECT DISTINCT
            c.curve_id,
            c.curve_name,
            c.curve_name_original,
            c.unit,
            c.point_count,
            c.dataset_id,
            a.pwls_property_id,
            pp.property_name,
            COALESCE(a.quantity_type, pp.quantity_type)
        FROM curves c
        JOIN datasets d ON d.dataset_id = c.dataset_id
        LEFT JOIN aliases a ON (
            UPPER(c.curve_name) = UPPER(a.standard_mnemonic)
            OR UPPER(c.curve_name) = UPPER(a.original_name)
            OR UPPER(c.curve_name) = UPPER(a.mnemonic)
            OR UPPER(COALESCE(c.curve_name_original, '')) = UPPER(a.standard_mnemonic)
            OR UPPER(COALESCE(c.curve_name_original, '')) = UPPER(a.original_name)
            OR UPPER(COALESCE(c.curve_name_original, '')) = UPPER(a.mnemonic)
        )
        LEFT JOIN pwls_properties pp ON pp.property_id = a.pwls_property_id
        WHERE c.well_id = ?
        AND c.is_active = TRUE
        AND d.is_active = TRUE
        {dataset_filter_sql}
        AND ({condition_sql})
        ORDER BY c.point_count DESC
    """
    rows = conn.execute(sql, [well_id, *dataset_params, *params]).fetchall()

    matches: list[CurveMatch] = []
    seen: set[str] = set()
    for row in rows:
        curve_id = row[0]
        if curve_id in seen:
            continue
        seen.add(curve_id)
        matches.append(
            CurveMatch(
                curve_id=str(row[0]),
                curve_name=row[1],
                curve_name_original=row[2],
                unit=row[3],
                point_count=int(row[4]),
                dataset_id=row[5],
                pwls_property_id=row[6],
                pwls_property_name=row[7],
                quantity_type=row[8],
                resolved_via=resolved_via,
            )
        )
    return matches


def _resolve_curve_for_well(
    conn: duckdb.DuckDBPyConnection,
    well_id: str,
    term: str,
    dataset_ids: list[str],
) -> tuple[Optional[CurveMatch], list[CurveMatch]]:
    if _is_uuid(term):
        matches = _query_curve_matches(
            conn,
            well_id,
            dataset_ids,
            "c.curve_id = ?",
            [term],
            "curve_id",
        )
        return (matches[0] if matches else None, matches)

    steps = [
        ("UPPER(c.curve_name) = UPPER(?)", [term], "exact_match"),
        ("UPPER(COALESCE(c.curve_name_original, '')) = UPPER(?)", [term], "original_match"),
        (
            """(
                UPPER(COALESCE(a.original_name, '')) = UPPER(?)
                OR UPPER(COALESCE(a.standard_mnemonic, '')) = UPPER(?)
                OR UPPER(COALESCE(a.mnemonic, '')) = UPPER(?)
            )""",
            [term, term, term],
            "alias",
        ),
        ("pp.property_name ILIKE ?", [f"%{term}%"], "pwls_property"),
    ]

    for condition_sql, params, resolved_via in steps:
        matches = _query_curve_matches(conn, well_id, dataset_ids, condition_sql, params, resolved_via)
        if matches:
            return matches[0], matches

    return None, []


def _resolve_term_matches(
    conn: duckdb.DuckDBPyConnection,
    well_id: str,
    term: str,
    dataset_ids: list[str],
) -> list[CurveMatch]:
    if not term:
        # Return all active curves for this well - ordered by point_count DESC in _query_curve_matches
        # Limit to 50 results to keep the initial dropdown manageable
        return _query_curve_matches(conn, well_id, dataset_ids, "1=1", [], "all_curves")[:50]

    if _is_uuid(term):
        return _query_curve_matches(conn, well_id, dataset_ids, "c.curve_id = ?", [term], "curve_id")

    matches: list[CurveMatch] = []
    seen: set[str] = set()
    for condition_sql, params, resolved_via in [
        ("UPPER(c.curve_name) = UPPER(?)", [term], "exact_match"),
        ("UPPER(COALESCE(c.curve_name_original, '')) = UPPER(?)", [term], "original_match"),
        (
            """(
                UPPER(COALESCE(a.original_name, '')) = UPPER(?)
                OR UPPER(COALESCE(a.standard_mnemonic, '')) = UPPER(?)
                OR UPPER(COALESCE(a.mnemonic, '')) = UPPER(?)
            )""",
            [term, term, term],
            "alias",
        ),
        ("pp.property_name ILIKE ?", [f"%{term}%"], "pwls_property"),
    ]:
        step_matches = _query_curve_matches(conn, well_id, dataset_ids, condition_sql, params, resolved_via)
        for match in step_matches:
            if match.curve_id in seen:
                continue
            seen.add(match.curve_id)
            matches.append(match)

    return matches


@dataclass
class FilterMeta:
    filter_id: str
    logic: str
    inverted: bool
    column: Optional[str]
    active: bool
    static_pass: Optional[bool]
    column_index: Optional[int] = None


def _build_filter_expression(
    filter_obj: dict,
    well_id: str,
    conn: duckdb.DuckDBPyConnection,
    select_parts: list[str],
    select_params: list[Any],
    joins: list[str],
    join_params: list[Any],
) -> FilterMeta:
    filter_id = filter_obj.get('filterId') or str(uuid4())
    safe_id = ''.join([char if char.isalnum() or char == '_' else '_' for char in filter_id])
    logic = filter_obj.get('logic', 'AND').upper()
    inverted = bool(filter_obj.get('inverted', False))
    filter_type = filter_obj.get('type')

    if not filter_obj.get('enabled', True):
        return FilterMeta(filter_id, logic, inverted, None, False, None)

    if filter_type == 'well':
        well_ids = filter_obj.get('wellIds', [])
        static_pass = well_id in well_ids if well_ids else True
        return FilterMeta(filter_id, logic, inverted, None, True, static_pass)

    if filter_type == 'depth_range':
        depth_from = filter_obj.get('depthFrom')
        depth_to = filter_obj.get('depthTo')
        if depth_from is None or depth_to is None:
            return FilterMeta(filter_id, logic, inverted, None, False, None)
        column = f"pass_{safe_id}"
        select_parts.append(f"(cd_x.depth BETWEEN ? AND ?) AS {column}")
        select_params.extend([depth_from, depth_to])
        return FilterMeta(filter_id, logic, inverted, column, True, None)

    if filter_type == 'formation':
        formation_names = filter_obj.get('formationNames', [])
        if not formation_names:
            return FilterMeta(filter_id, logic, inverted, None, False, None)
        ranges = _get_formation_ranges(conn, well_id, formation_names)
        if not ranges:
            return FilterMeta(filter_id, logic, inverted, None, False, None)
        column = f"pass_{safe_id}"
        clauses = []
        for depth_from, depth_to in ranges:
            clauses.append("(cd_x.depth BETWEEN ? AND ?)")
            select_params.extend([depth_from, depth_to])
        joined = " OR ".join(clauses)
        select_parts.append(f"({joined}) AS {column}")
        return FilterMeta(filter_id, logic, inverted, column, True, None)

    if filter_type == 'cluster':
        curve_id = filter_obj.get('clusterCurveId') or filter_obj.get('curveId')
        cluster_ids = filter_obj.get('clusterIds', [])
        if not curve_id or not cluster_ids:
            return FilterMeta(filter_id, logic, inverted, None, False, None)
        alias = f"cluster_{safe_id}"
        joins.append(f"LEFT JOIN curve_data {alias} ON {alias}.curve_id = ? AND {alias}.depth = cd_x.depth")
        join_params.append(curve_id)
        placeholders = ",".join(["?"] * len(cluster_ids))
        column = f"pass_{safe_id}"
        select_parts.append(
            f"({alias}.quality_flag < 3 AND {alias}.value IS NOT NULL AND ROUND({alias}.value) IN ({placeholders})) AS {column}"
        )
        select_params.extend(cluster_ids)
        return FilterMeta(filter_id, logic, inverted, column, True, None)

    if filter_type == 'curve_expression':
        curve_id = filter_obj.get('expressionCurveId') or filter_obj.get('curveId')
        conditions = filter_obj.get('conditions', [])
        if not curve_id or not conditions:
            return FilterMeta(filter_id, logic, inverted, None, False, None)
        alias = f"expr_{safe_id}"
        joins.append(f"LEFT JOIN curve_data {alias} ON {alias}.curve_id = ? AND {alias}.depth = cd_x.depth")
        join_params.append(curve_id)
        column = f"pass_{safe_id}"
        sub_parts: list[str] = []
        for index, cond in enumerate(conditions):
            operator = cond.get('operator')
            value = cond.get('value')
            value2 = cond.get('value2')
            if operator is None or value is None:
                continue
            condition_logic = cond.get('logic', 'AND').upper()
            if operator == 'between':
                if value2 is None:
                    continue
                clause = f"{alias}.value BETWEEN ? AND ?"
                select_params.extend([value, value2])
            else:
                clause = f"{alias}.value {operator} ?"
                select_params.append(value)
            if index == 0:
                sub_parts.append(clause)
            else:
                sub_parts.append(f"{condition_logic} {clause}")
        if not sub_parts:
            return FilterMeta(filter_id, logic, inverted, None, False, None)
        select_parts.append(
            f"({alias}.quality_flag < 3 AND {alias}.value IS NOT NULL AND ({' '.join(sub_parts)})) AS {column}"
        )
        return FilterMeta(filter_id, logic, inverted, column, True, None)

    return FilterMeta(filter_id, logic, inverted, None, False, None)


def _get_formation_ranges(
    conn: duckdb.DuckDBPyConnection,
    well_id: str,
    formation_names: list[str],
) -> list[tuple[float, float]]:
    if not formation_names:
        return []
    rows = conn.execute(
        f"""
        SELECT formation_name, top_depth_md, base_depth_md
        FROM formation_tops
        WHERE well_id = ?
        AND is_active = TRUE
        ORDER BY top_depth_md
        """,
        [well_id],
    ).fetchall()
    if not rows:
        return []

    ranges: list[tuple[float, float]] = []
    sorted_rows = sorted(rows, key=lambda item: item[1])
    for index, row in enumerate(sorted_rows):
        formation_name = row[0]
        if formation_name not in formation_names:
            continue
        top_depth = float(row[1])
        base_depth = row[2]
        if base_depth is not None:
            ranges.append((top_depth, float(base_depth)))
            continue
        if index + 1 < len(sorted_rows):
            next_depth = sorted_rows[index + 1][1]
            ranges.append((top_depth, float(next_depth)))
    return ranges


def _evaluate_filter_stack(
    filters: list[dict],
    filter_meta: list[FilterMeta],
    pass_columns: dict[str, np.ndarray],
    n_points: int,
) -> tuple[np.ndarray, list[list[str]]]:
    if n_points == 0:
        return np.array([], dtype=bool), []

    combined: Optional[np.ndarray] = None
    matched_filters: list[list[str]] = [[] for _ in range(n_points)]

    for meta in filter_meta:
        if not meta.active:
            continue
        if meta.column is None and meta.static_pass is None:
            continue
        if meta.column is not None:
            passes = pass_columns.get(meta.column)
            if passes is None:
                continue
        else:
            passes = np.full(n_points, bool(meta.static_pass), dtype=bool)

        if meta.inverted:
            passes = np.logical_not(passes)

        for idx, passes_filter in enumerate(passes):
            if passes_filter:
                matched_filters[idx].append(meta.filter_id)

        if combined is None:
            combined = passes.copy()
        else:
            if meta.logic == 'OR':
                combined = np.logical_or(combined, passes)
            else:
                combined = np.logical_and(combined, passes)

    if combined is None:
        combined = np.full(n_points, True, dtype=bool)

    return combined, matched_filters


def _build_crossplot_query(
    x_curve_id: str,
    y_curve_id: str,
    color_curve_id: Optional[str],
    filters: list[dict],
    depth_from: Optional[float],
    depth_to: Optional[float],
    well_id: str,
    conn: duckdb.DuckDBPyConnection,
) -> tuple[str, list[Any], list[FilterMeta]]:
    select_parts = ["cd_x.depth AS depth", "cd_x.value AS x", "cd_y.value AS y"]
    select_params: list[Any] = []
    joins = ["JOIN curve_data cd_y ON cd_y.curve_id = ? AND cd_y.depth = cd_x.depth"]
    join_params: list[Any] = [y_curve_id]
    where_parts = [
        "cd_x.curve_id = ?",
        "cd_x.quality_flag < 3",
        "cd_y.quality_flag < 3",
        "cd_x.value IS NOT NULL",
        "cd_y.value IS NOT NULL",
    ]
    where_params: list[Any] = [x_curve_id]

    if color_curve_id:
        joins.append("LEFT JOIN curve_data cd_c ON cd_c.curve_id = ? AND cd_c.depth = cd_x.depth")
        join_params.append(color_curve_id)
        select_parts.append(
            "CASE WHEN cd_c.quality_flag < 3 AND cd_c.value IS NOT NULL THEN cd_c.value ELSE NULL END AS c"
        )
    else:
        select_parts.append("NULL AS c")

    if depth_from is not None:
        where_parts.append("cd_x.depth >= ?")
        where_params.append(depth_from)
    if depth_to is not None:
        where_parts.append("cd_x.depth <= ?")
        where_params.append(depth_to)

    filter_meta: list[FilterMeta] = []
    for filter_obj in filters:
        meta = _build_filter_expression(
            filter_obj,
            well_id,
            conn,
            select_parts,
            select_params,
            joins,
            join_params,
        )
        if meta.column is not None:
            meta.column_index = len(select_parts) - 1
        filter_meta.append(meta)

    select_clause = ", ".join(select_parts)
    join_clause = " ".join(joins)
    where_clause = " AND ".join(where_parts)
    sql = f"SELECT {select_clause} FROM curve_data cd_x {join_clause} WHERE {where_clause} ORDER BY cd_x.depth"
    params = [*select_params, *join_params, *where_params]
    return sql, params, filter_meta


def _calculate_r2(y_true: np.ndarray, y_pred: np.ndarray) -> float:
    y_mean = np.mean(y_true)
    ss_tot = np.sum((y_true - y_mean) ** 2)
    if ss_tot == 0:
        return 0.0
    ss_res = np.sum((y_true - y_pred) ** 2)
    return float(1 - ss_res / ss_tot)


def _calculate_rmse(y_true: np.ndarray, y_pred: np.ndarray) -> float:
    return float(np.sqrt(np.mean((y_true - y_pred) ** 2)))


def _coerce_bool_array(values: np.ndarray) -> np.ndarray:
    result: list[bool] = []
    for value in values:
        if isinstance(value, (bool, np.bool_)):
            result.append(bool(value))
        elif isinstance(value, (int, float, np.integer, np.floating)):
            result.append(value != 0)
        elif isinstance(value, str):
            result.append(value.strip().lower() in ('true', 't', '1'))
        else:
            result.append(bool(value))
    return np.array(result, dtype=bool)

def _confidence_band(y_pred: np.ndarray, confidence: float) -> tuple[np.ndarray, np.ndarray]:
    if confidence <= 0:
        return y_pred, y_pred
    z = 1.96
    if confidence not in (0.95, 0.0):
        z = 1.96
    residual_std = np.std(y_pred)
    delta = z * residual_std
    return y_pred + delta, y_pred - delta


def _safe_eval_equation(equation: str, x: np.ndarray) -> np.ndarray:
    import ast

    allowed_names = {
        'x': x,
        'exp': np.exp,
        'log': np.log,
        'log10': np.log10,
        'sqrt': np.sqrt,
        'sin': np.sin,
        'cos': np.cos,
        'abs': np.abs,
        'pi': np.pi,
        'e': np.e,
    }

    node = ast.parse(equation, mode='eval')

    for child in ast.walk(node):
        if isinstance(child, ast.Call):
            if not isinstance(child.func, ast.Name) or child.func.id not in allowed_names:
                raise ValueError("Invalid function in equation")
        elif isinstance(child, ast.Name):
            if child.id not in allowed_names:
                raise ValueError("Invalid symbol in equation")
        elif isinstance(child, (ast.BinOp, ast.UnaryOp, ast.Expression, ast.Load, ast.Constant, ast.Pow)):
            continue
        elif isinstance(child, (ast.Add, ast.Sub, ast.Mult, ast.Div, ast.Mod, ast.USub, ast.UAdd)):
            continue
        else:
            raise ValueError("Invalid expression in equation")

    compiled = compile(node, '<equation>', 'eval')
    result = eval(compiled, {"__builtins__": {}}, allowed_names)
    return np.asarray(result, dtype=float)


def _format_equation_removed():
    pass


def _resolve_curve_name(conn: duckdb.DuckDBPyConnection, curve_id: str) -> Optional[str]:
    row = conn.execute(
        "SELECT curve_name FROM curves WHERE curve_id = ?",
        [curve_id],
    ).fetchone()
    return row[0] if row else None


def _curve_quantity_type(conn: duckdb.DuckDBPyConnection, curve_name: str) -> Optional[str]:
    defaults = get_display_defaults(conn, curve_name)
    return defaults.get('quantity_type') if defaults else None


def _is_porosity(quantity_type: Optional[str]) -> bool:
    if not quantity_type:
        return False
    return 'porosity' in quantity_type


def _is_resistivity(quantity_type: Optional[str]) -> bool:
    if not quantity_type:
        return False
    return 'resistivity' in quantity_type


@router.get("/crossplot/data")
def get_crossplot_data(
    well_ids: str = Query(..., description="Comma-separated well IDs"),
    dataset_ids: Optional[str] = Query(None, description="Comma-separated dataset IDs"),
    x_curve: str = Query(...),
    y_curve: str = Query(...),
    color_curve: Optional[str] = Query(None),
    depth_from: Optional[float] = Query(None),
    depth_to: Optional[float] = Query(None),
    filters: Optional[str] = Query(None),
) -> dict:
    try:
        with get_db.locked_connection() as _:
            conn = _get_connection()
            resolved_filters: list[dict] = []
            if filters:
                try:
                    resolved_filters = json.loads(filters)
                except json.JSONDecodeError:
                    raise HTTPException(status_code=400, detail="Invalid filters JSON")

            well_id_list = _parse_csv_list(well_ids)
            if not well_id_list:
                raise HTTPException(status_code=400, detail="well_ids is required")
            dataset_id_list = _parse_csv_list(dataset_ids)

            wells_meta = []
            all_points: list[dict] = []
            ambiguous_matches: list[dict] = []

            total_points = 0
            x_values: list[float] = []
            y_values: list[float] = []
            c_values: list[float] = []

            for index, well_id in enumerate(well_id_list):
                x_match, x_candidates = _resolve_curve_for_well(conn, well_id, x_curve, dataset_id_list)
                y_match, y_candidates = _resolve_curve_for_well(conn, well_id, y_curve, dataset_id_list)
                c_match = None
                c_candidates: list[CurveMatch] = []
                if color_curve:
                    c_match, c_candidates = _resolve_curve_for_well(conn, well_id, color_curve, dataset_id_list)

                if x_candidates and len(x_candidates) > 1:
                    ambiguous_matches.append({
                        "well_id": well_id,
                        "term": x_curve,
                        "candidates": [match.__dict__ for match in x_candidates],
                    })
                if y_candidates and len(y_candidates) > 1:
                    ambiguous_matches.append({
                        "well_id": well_id,
                        "term": y_curve,
                        "candidates": [match.__dict__ for match in y_candidates],
                    })
                if c_candidates and len(c_candidates) > 1:
                    ambiguous_matches.append({
                        "well_id": well_id,
                        "term": color_curve,
                        "candidates": [match.__dict__ for match in c_candidates],
                    })

                if not x_match or not y_match:
                    continue

                sql, params, filter_meta = _build_crossplot_query(
                    x_match.curve_id,
                    y_match.curve_id,
                    c_match.curve_id if c_match else None,
                    resolved_filters,
                    depth_from,
                    depth_to,
                    well_id,
                    conn,
                )
                rows = conn.execute(sql, params).fetchall()
                if not rows:
                    continue

                data = np.array(rows, dtype=object)
                depths = data[:, 0].astype(float)
                x_arr = data[:, 1].astype(float)
                y_arr = data[:, 2].astype(float)
                c_arr = data[:, 3]

                pass_columns: dict[str, np.ndarray] = {}
                if len(rows) > 0 and len(data[0]) > 4:
                    for meta in filter_meta:
                        if meta.column and meta.column_index is not None:
                            pass_columns[meta.column] = _coerce_bool_array(data[:, meta.column_index])

                passes_filters, matched_filters = _evaluate_filter_stack(
                    resolved_filters,
                    filter_meta,
                    pass_columns,
                    len(depths),
                )

                well_name_row = conn.execute(
                    "SELECT well_name FROM wells WHERE well_id = ?",
                    [well_id],
                ).fetchone()
                well_name = well_name_row[0] if well_name_row else well_id
                color_assigned = WELL_PALETTE[index % len(WELL_PALETTE)]

                dataset_id = x_match.dataset_id if x_match.dataset_id == y_match.dataset_id else None

                wells_meta.append({
                    "well_id": well_id,
                    "well_name": well_name,
                    "color_assigned": color_assigned,
                    "x_curve": {
                        "curve_id": x_match.curve_id,
                        "curve_name": x_match.curve_name,
                        "unit": x_match.unit,
                        "resolved_via": x_match.resolved_via,
                    },
                    "y_curve": {
                        "curve_id": y_match.curve_id,
                        "curve_name": y_match.curve_name,
                        "unit": y_match.unit,
                        "resolved_via": y_match.resolved_via,
                    },
                    "color_curve": {
                        "curve_id": c_match.curve_id,
                        "curve_name": c_match.curve_name,
                        "unit": c_match.unit,
                        "resolved_via": c_match.resolved_via,
                    } if c_match else None,
                    "point_count": len(depths),
                })

                total_points += len(depths)
                x_values.extend(x_arr.tolist())
                y_values.extend(y_arr.tolist())
                for value in c_arr:
                    if value is None:
                        continue
                    c_values.append(float(value))

                for idx in range(len(depths)):
                    all_points.append({
                        "well_id": well_id,
                        "dataset_id": dataset_id,
                        "depth": float(depths[idx]),
                        "x": float(x_arr[idx]),
                        "y": float(y_arr[idx]),
                        "c": float(c_arr[idx]) if c_arr[idx] is not None else None,
                        "passes_filters": bool(passes_filters[idx]) if len(passes_filters) else True,
                        "matched_filters": matched_filters[idx] if matched_filters else [],
                    })

            def _range(values: list[float]) -> dict:
                if not values:
                    return {"min": None, "max": None}
                return {"min": float(min(values)), "max": float(max(values))}

            return {
                "wells": wells_meta,
                "points": all_points,
                "total_points": total_points,
                "x_range": _range(x_values),
                "y_range": _range(y_values),
                "c_range": _range(c_values),
                "ambiguous_matches": ambiguous_matches,
            }
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.get("/crossplot/mineral-lines")
def get_crossplot_mineral_lines(
    x_curve: str = Query(...),
    y_curve: str = Query(...),
) -> dict:
    try:
        with get_db.locked_connection() as _:
            conn = _get_connection()
            x_name = x_curve
            y_name = y_curve
            x_id = x_curve if _is_uuid(x_curve) else None
            y_id = y_curve if _is_uuid(y_curve) else None

            if x_id:
                x_resolved = _resolve_curve_name(conn, x_id)
                if x_resolved:
                    x_name = x_resolved
            if y_id:
                y_resolved = _resolve_curve_name(conn, y_id)
                if y_resolved:
                    y_name = y_resolved

            x_type = _curve_quantity_type(conn, x_name)
            y_type = _curve_quantity_type(conn, y_name)
            if not x_type or not y_type:
                return {"lines": []}

            from petrophysics import crossplot_templates
            result = crossplot_templates.get_for_axes(x_type, y_type)
            lines = result.get("lines", [])

            # [FIX] Mineral line scaling mismatch (fractional vs PU)
            # If the data suggests 0-100 scale (Porosity Units) but template is 0-1, scale it.
            x_mult = 1.0
            y_mult = 1.0

            if _is_porosity(x_type):
                # Check max value in DB for this curve name or ID
                q = "SELECT MAX(max_value) FROM curves WHERE " + ("curve_id = ?" if x_id else "curve_name = ?")
                row = conn.execute(q, [x_id or x_name]).fetchone()
                if row and row[0] is not None and row[0] > 1.0:
                    x_mult = 100.0

            if _is_porosity(y_type):
                q = "SELECT MAX(max_value) FROM curves WHERE " + ("curve_id = ?" if y_id else "curve_name = ?")
                row = conn.execute(q, [y_id or y_name]).fetchone()
                if row and row[0] is not None and row[0] > 1.0:
                    y_mult = 100.0

            if x_mult != 1.0 or y_mult != 1.0:
                scaled_lines = []
                for line in lines:
                    new_line = dict(line)
                    new_line["points"] = [
                        {"x": p["x"] * x_mult, "y": p["y"] * y_mult}
                        for p in line["points"]
                    ]
                    scaled_lines.append(new_line)
                return {"lines": scaled_lines}

            return {"lines": lines}
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.get("/crossplot/available-curves")
def get_available_curves(well_ids: List[str] = Query(...)) -> dict:
    try:
        with get_db.locked_connection() as _:
            conn = _get_connection()
            if not well_ids:
                return {"curves": []}
            
            placeholders = ','.join(['?'] * len(well_ids))
            sql = f"""
                SELECT DISTINCT curve_name
                FROM curves
                WHERE well_id IN ({placeholders})
                AND is_active = TRUE
                AND point_count > 0
                ORDER BY curve_name ASC
            """
            rows = conn.execute(sql, well_ids).fetchall()
            return {"curves": [row[0] for row in rows]}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.post("/crossplot/resolve-curve")
def resolve_curve(request: ResolveCurveRequest) -> dict:
    try:
        with get_db.locked_connection() as _:
            conn = _get_connection()
            matches: list[dict] = []

            if not request.term:
                # Optimized Auto-Suggest: Return unique aliases/properties across all requested wells
                if not request.well_ids:
                    return {"matches": []}
                
                placeholders = ','.join(['?'] * len(request.well_ids))
                sql = f"""
                    SELECT DISTINCT
                        COALESCE(pp.property_name, a.standard_mnemonic) as display_name,
                        COALESCE(a.standard_mnemonic, c.curve_name) as curve_name,
                        SUM(c.point_count) as total_points,
                        MAX(COALESCE(a.quantity_type, pp.quantity_type)) as q_type,
                        MAX(c.unit) as rep_unit
                    FROM curves c
                    JOIN datasets d ON d.dataset_id = c.dataset_id
                    LEFT JOIN aliases a ON (
                        UPPER(c.curve_name) = UPPER(a.standard_mnemonic)
                        OR UPPER(c.curve_name) = UPPER(a.original_name)
                        OR UPPER(c.curve_name) = UPPER(a.mnemonic)
                        OR UPPER(COALESCE(c.curve_name_original, '')) = UPPER(a.standard_mnemonic)
                        OR UPPER(COALESCE(c.curve_name_original, '')) = UPPER(a.original_name)
                        OR UPPER(COALESCE(c.curve_name_original, '')) = UPPER(a.mnemonic)
                    )
                    LEFT JOIN pwls_properties pp ON pp.property_id = a.pwls_property_id
                    WHERE c.well_id IN ({placeholders})
                    AND c.is_active = TRUE
                    AND d.is_active = TRUE
                    AND (a.standard_mnemonic IS NOT NULL OR pp.property_name IS NOT NULL)
                    GROUP BY 1, 2
                    ORDER BY total_points DESC
                    LIMIT 20
                """
                rows = conn.execute(sql, request.well_ids).fetchall()
                for row in rows:
                    display_name = row[0]
                    curve_name = row[1]
                    matches.append({
                        "well_id": "all",
                        "well_name": "Suggested Types",
                        "curve_id": curve_name,  # Use mnemonic as ID for global resolution
                        "curve_name": curve_name,
                        "curve_name_original": None,
                        "unit": row[4] or "",
                        "point_count": int(row[2]),
                        "resolved_via": "alias",
                        "pwls_property": display_name,
                        "quantity_type": row[3],
                        "display_name": display_name,
                    })
                return {"matches": matches}

            for well_id in request.well_ids:
                well_name_row = conn.execute(
                    "SELECT well_name FROM wells WHERE well_id = ?",
                    [well_id],
                ).fetchone()
                well_name = well_name_row[0] if well_name_row else well_id

                curve_matches = _resolve_term_matches(conn, well_id, request.term, [])
                for match in curve_matches:
                    display_defaults = get_display_defaults(conn, match.curve_name)
                    matches.append({
                        "well_id": well_id,
                        "well_name": well_name,
                        "curve_id": match.curve_id,
                        "curve_name": match.curve_name,
                        "curve_name_original": match.curve_name_original,
                        "unit": match.unit,
                        "point_count": match.point_count,
                        "resolved_via": match.resolved_via,
                        "pwls_property": match.pwls_property_name,
                        "quantity_type": display_defaults.get('quantity_type'),
                        "display_name": display_defaults.get('display_name', match.curve_name),
                    })

            return {"matches": matches}
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.post("/crossplot/trendline/classical")
def trendline_classical(request: TrendlineClassicalRequest) -> dict:
    try:
        with get_db.locked_connection() as _:
            conn = _get_connection()

            all_x: list[float] = []
            all_y: list[float] = []

            # Optimization: Parse depths outside the loop
            well_depth_map: dict[str, set[float]] = {}
            if request.depths is not None:
                for item in request.depths:
                    parts = item.split('|')
                    if len(parts) == 2:
                        w_id, d_val = parts[0], float(parts[1])
                        if w_id not in well_depth_map:
                            well_depth_map[w_id] = set()
                        well_depth_map[w_id].add(round(d_val, 4))

            for well_id in request.well_ids:
                # Resolve curves for this specific well
                x_match, _ = _resolve_curve_for_well(conn, well_id, request.x_curve, [])
                y_match, _ = _resolve_curve_for_well(conn, well_id, request.y_curve, [])
                
                if not x_match or not y_match:
                    # In a multi-well plot, some wells might not have the requested curves
                    continue

                sql, params, filter_meta = _build_crossplot_query(
                    x_match.curve_id,
                    y_match.curve_id,
                    None,
                    request.filters,
                    None,
                    None,
                    well_id,
                    conn,
                )
                rows = conn.execute(sql, params).fetchall()
                if not rows:
                    continue

                data = np.array(rows, dtype=object)
                x_arr = data[:, 1].astype(float)
                y_arr = data[:, 2].astype(float)

                if request.depths is not None:
                    # Strict filtering: if depths are provided, only include matches
                    target_depths = well_depth_map.get(well_id, set())
                    if target_depths:
                        mask = np.array([round(float(d), 4) in target_depths for d in data[:, 0]])
                        x_arr = x_arr[mask]
                        y_arr = y_arr[mask]
                    else:
                        # This well has no selected points for the requested group/selection
                        x_arr = np.array([], dtype=float)
                        y_arr = np.array([], dtype=float)
                elif request.apply_to == 'filtered' and request.filters:
                    pass_columns: dict[str, np.ndarray] = {}
                    if len(data[0]) > 4:
                        for meta in filter_meta:
                            if meta.column and meta.column_index is not None:
                                pass_columns[meta.column] = _coerce_bool_array(data[:, meta.column_index])
                    passes, _ = _evaluate_filter_stack(request.filters, filter_meta, pass_columns, len(x_arr))
                    if len(passes):
                        mask = passes.astype(bool)
                        x_arr = x_arr[mask]
                        y_arr = y_arr[mask]

                all_x.extend(x_arr.tolist())
                all_y.extend(y_arr.tolist())

            if not all_x or not all_y:
                raise HTTPException(status_code=400, detail="No data available for trendline")

            x = np.asarray(all_x, dtype=float)
            y = np.asarray(all_y, dtype=float)

            trendline_type = request.trendline_type
            degree = request.degree or 1
            coefficients: list[float] = []
            equation_str = ""
            y_pred = None

            if trendline_type == 'custom':
                if not request.equation:
                    raise HTTPException(status_code=400, detail="Custom equation is required")
                y_pred = _safe_eval_equation(request.equation, x)
                coefficients = []
                equation_str = request.equation
            else:
                if trendline_type == 'pickett':
                    # Pickett plot only makes sense for resistivity vs porosity
                    # We use the quantity type from the last resolved well matches
                    # (assumes consistency across wells for the same property/name)
                    x_qt = x_match.quantity_type if x_match else None
                    y_qt = y_match.quantity_type if y_match else None
                    
                    if not x_qt or not y_qt:
                        raise HTTPException(status_code=400, detail="Curve quantity types not found")
                        
                    if not _is_porosity(x_qt) or not _is_resistivity(y_qt):
                        raise HTTPException(status_code=400, detail="Pickett plot requires porosity vs resistivity")

                from petrophysics.equations import get_equation
                eq_module = get_equation(f"trendline_{trendline_type}")
                if not eq_module:
                    raise HTTPException(status_code=400, detail="Unsupported trendline type")
                try:
                    result = eq_module.compute(x, y, degree=degree)
                    y_pred = result["y_pred"]
                    coefficients = result["coefficients"]
                    equation_str = result["equation_str"]
                except ValueError as e:
                    raise HTTPException(status_code=400, detail=str(e))

            if y_pred is None:
                raise HTTPException(status_code=400, detail="Trendline could not be fitted")

            r2 = round(_calculate_r2(y, y_pred), 4)
            rmse = round(_calculate_rmse(y, y_pred), 4)

            x_smooth = np.linspace(np.min(x), np.max(x), 200)
            if trendline_type == 'custom':
                y_smooth = _safe_eval_equation(request.equation or '', x_smooth)
            else:
                try:
                    from petrophysics.equations import get_equation
                    eq_module = get_equation(f"trendline_{trendline_type}")
                    if eq_module and hasattr(eq_module, 'evaluate'):
                        y_smooth = eq_module.evaluate(x_smooth, coefficients, degree=degree)
                    else:
                        y_smooth = y_pred
                except ValueError:
                    y_smooth = y_pred

            ci_upper = ci_lower = None
            if request.confidence_interval and request.confidence_interval > 0:
                upper, lower = _confidence_band(y_smooth, request.confidence_interval)
                ci_upper = [{"x": float(xi), "y": float(yi)} for xi, yi in zip(x_smooth, upper)]
                ci_lower = [{"x": float(xi), "y": float(yi)} for xi, yi in zip(x_smooth, lower)]

            return {
                "trendline_id": str(uuid4()),
                "trendline_type": trendline_type,
                "degree": degree if trendline_type == 'polynomial' else None,
                "equation_str": equation_str,
                "coefficients": coefficients,
                "r2": r2,
                "rmse": rmse,
                "n_points": len(x),
                "applied_to": request.apply_to,
                "curve_points": [{"x": float(xi), "y": float(yi)} for xi, yi in zip(x_smooth, y_smooth)],
                "ci_upper": ci_upper,
                "ci_lower": ci_lower,
            }
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.post("/crossplot/trendline/ml")
def trendline_ml(request: TrendlineMLRequest) -> dict:
    try:
        from sklearn.ensemble import GradientBoostingRegressor, RandomForestRegressor
        from sklearn.gaussian_process import GaussianProcessRegressor
        from sklearn.gaussian_process.kernels import RBF, WhiteKernel
        from sklearn.model_selection import cross_val_score
        from sklearn.neural_network import MLPRegressor
        from sklearn.svm import SVR
        import joblib
        sklearn_available = True
    except Exception:
        sklearn_available = False

    try:
        with get_db.locked_connection() as _:
            conn = _get_connection()
            all_x: list[float] = []
            all_y: list[float] = []

            well_depth_map: dict[str, set[float]] = {}
            if request.depths is not None:
                for item in request.depths:
                    parts = item.split('|')
                    if len(parts) == 2:
                        w_id, d_val = parts[0], float(parts[1])
                        if w_id not in well_depth_map:
                            well_depth_map[w_id] = set()
                        well_depth_map[w_id].add(round(d_val, 4))

            for well_id in request.well_ids:
                # Resolve curves for this specific well
                x_match, _ = _resolve_curve_for_well(conn, well_id, request.x_curve, [])
                y_match, _ = _resolve_curve_for_well(conn, well_id, request.y_curve, [])
                
                if not x_match or not y_match:
                    continue

                sql, params, filter_meta = _build_crossplot_query(
                    x_match.curve_id,
                    y_match.curve_id,
                    None,
                    request.filters,
                    None,
                    None,
                    well_id,
                    conn,
                )
                rows = conn.execute(sql, params).fetchall()
                if not rows:
                    continue
                data = np.array(rows, dtype=object)
                x_arr = data[:, 1].astype(float)
                y_arr = data[:, 2].astype(float)

                if request.depths is not None:
                    # Strict filtering: if depths are provided, only include matches
                    target_depths = well_depth_map.get(well_id, set())
                    if target_depths:
                        mask = np.array([round(float(d), 4) in target_depths for d in data[:, 0]])
                        x_arr = x_arr[mask]
                        y_arr = y_arr[mask]
                    else:
                        # This well has no selected points for the requested group/selection
                        x_arr = np.array([], dtype=float)
                        y_arr = np.array([], dtype=float)
                elif request.apply_to == 'filtered' and request.filters:
                    pass_columns: dict[str, np.ndarray] = {}
                    if len(data[0]) > 4:
                        for meta in filter_meta:
                            if meta.column and meta.column_index is not None:
                                pass_columns[meta.column] = _coerce_bool_array(data[:, meta.column_index])
                    passes, _ = _evaluate_filter_stack(request.filters, filter_meta, pass_columns, len(x_arr))
                    if len(passes):
                        mask = passes.astype(bool)
                        x_arr = x_arr[mask]
                        y_arr = y_arr[mask]

                all_x.extend(x_arr.tolist())
                all_y.extend(y_arr.tolist())

            if not all_x or not all_y:
                raise HTTPException(status_code=400, detail="No data available for trendline")

            x = np.asarray(all_x, dtype=float).reshape(-1, 1)
            y = np.asarray(all_y, dtype=float)

            algorithm = request.algorithm
            hyperparams = request.hyperparameters or {}

            if sklearn_available:
                model_map = {
                    'random_forest': RandomForestRegressor,
                    'gradient_boosting': GradientBoostingRegressor,
                    'neural_network': MLPRegressor,
                    'svr': SVR,
                    'gaussian_process': GaussianProcessRegressor,
                }
                if algorithm not in model_map:
                    raise HTTPException(status_code=400, detail="Unsupported algorithm")

                if algorithm == 'gaussian_process':
                    kernel = RBF() + WhiteKernel()
                    model = GaussianProcessRegressor(kernel=kernel, n_restarts_optimizer=5)
                else:
                    if 'random_state' not in hyperparams and algorithm in ('random_forest', 'gradient_boosting', 'neural_network'):
                        hyperparams['random_state'] = 42
                    model = model_map[algorithm](**hyperparams)

                cv_scores = []
                if request.cross_validate:
                    cv_scores = cross_val_score(model, x, y, cv=request.cv_folds, scoring='r2').tolist()

                model.fit(x, y)
                y_pred = model.predict(x)

                r2 = round(_calculate_r2(y, y_pred), 4)
                rmse = round(_calculate_rmse(y, y_pred), 4)

                x_smooth = np.linspace(float(np.min(x)), float(np.max(x)), 200)
                x_smooth_reshaped = x_smooth.reshape(-1, 1)
                if algorithm == 'gaussian_process':
                    y_smooth, sigma = model.predict(x_smooth_reshaped, return_std=True)
                    ci_upper = (y_smooth + 2 * sigma).tolist()
                    ci_lower = (y_smooth - 2 * sigma).tolist()
                else:
                    y_smooth = model.predict(x_smooth_reshaped)
                    upper, lower = _confidence_band(y_smooth, 0.95)
                    ci_upper = upper.tolist()
                    ci_lower = lower.tolist()
            else:
                model = None
                coeffs = np.polyfit(x.flatten(), y, 1)
                y_pred = np.polyval(coeffs, x.flatten())
                r2 = round(_calculate_r2(y, y_pred), 4)
                rmse = round(_calculate_rmse(y, y_pred), 4)

                def _predict(values: np.ndarray) -> np.ndarray:
                    return coeffs[0] * values + coeffs[1]

                cv_scores = []
                if request.cross_validate:
                    indices = np.arange(len(x))
                    folds = np.array_split(indices, request.cv_folds)
                    for fold in folds:
                        train_idx = np.setdiff1d(indices, fold)
                        test_idx = fold
                        train_coeffs = np.polyfit(x[train_idx].flatten(), y[train_idx], 1)
                        preds = train_coeffs[0] * x[test_idx].flatten() + train_coeffs[1]
                        cv_scores.append(_calculate_r2(y[test_idx], preds))

                x_smooth = np.linspace(float(np.min(x)), float(np.max(x)), 200)
                y_smooth = _predict(x_smooth)
                upper, lower = _confidence_band(y_smooth, 0.95)
                ci_upper = upper.tolist()
                ci_lower = lower.tolist()

            trendline_id = str(uuid4())
            active_project = get_active_project()
            project_path = active_project.get('project_path')
            model_path = None
            if project_path and sklearn_available and model is not None:
                model_dir = os.path.join(project_path, 'models')
                os.makedirs(model_dir, exist_ok=True)
                model_path = os.path.join(model_dir, f"{trendline_id}.joblib")
                joblib.dump(model, model_path)

            workflow_instance_id = None
            if request.save_as_workflow_node:
                workflow_instance_id = str(uuid4())
                workflow_json = {
                    "nodes": [
                        {
                            "node_id": "n1",
                            "node_type": "feature_builder",
                            "config": {"input_curves": [request.x_curve]},
                            "position": {"x": 100, "y": 200},
                        },
                        {
                            "node_id": "n2",
                            "node_type": "model_trainer",
                            "config": {
                                "algorithm": algorithm,
                                "hyperparameters": hyperparams,
                                "target_curve_id": request.y_curve,
                                "model_bytes_key": model_path,
                            },
                            "position": {"x": 400, "y": 200},
                        },
                    ],
                    "edges": [
                        {"from": "n1.output", "to": "n2.feature_matrix"},
                    ],
                }
                conn.execute(
                    """
                    INSERT INTO workflow_instances (
                        workflow_id, project_id, name, workflow_json, scope,
                        template_only, created_by, created_at, status
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?)
                    """,
                    [
                        workflow_instance_id,
                        active_project.get('project_id'),
                        f"ML Trendline: {request.x_curve} vs {request.y_curve}",
                        json.dumps(workflow_json),
                        'project',
                        False,
                        active_project.get('project_id') or 'system',
                        'complete',
                    ],
                )

            return {
                "trendline_id": trendline_id,
                "trendline_type": algorithm,
                "r2": r2,
                "rmse": rmse,
                "cv_r2_mean": round(float(np.mean(cv_scores)), 4) if cv_scores else None,
                "cv_r2_std": round(float(np.std(cv_scores)), 4) if cv_scores else None,
                "cv_scores": cv_scores,
                "n_points": len(x),
                "curve_points": [{"x": float(xi), "y": float(yi)} for xi, yi in zip(x_smooth, y_smooth)],
                "ci_upper": [{"x": float(xi), "y": float(yi)} for xi, yi in zip(x_smooth, ci_upper)] if ci_upper else None,
                "ci_lower": [{"x": float(xi), "y": float(yi)} for xi, yi in zip(x_smooth, ci_lower)] if ci_lower else None,
                "workflow_instance_id": workflow_instance_id,
            }
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
