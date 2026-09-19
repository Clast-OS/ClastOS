from __future__ import annotations

import duckdb
import numpy as np

from .crossplot_filters_eval import coerce_bool_array, evaluate_filter_stack
from .crossplot_filters_query import build_filter_expression
from .crossplot_types import FilterMeta, QueryResult

DEPTH_MATCH_TOLERANCE = 0.01


def zone_ranges(conn: duckdb.DuckDBPyConnection, well_id: str, dataset_name: str, zone_names: list[str]) -> list[tuple[float, float]]:
    params = [well_id, dataset_name]
    where = "zd.well_id = ? AND zd.name = ? AND zs.parent_slot_id IS NULL AND zs.zone_name IS NOT NULL AND TRIM(zs.zone_name) <> ''"
    if zone_names:
        where += f" AND zs.zone_name IN ({','.join(['?'] * len(zone_names))})"
        params.extend(zone_names)
    rows = conn.execute(f"SELECT zs.top_md, zs.base_md FROM zone_datasets zd JOIN zone_slots zs ON zs.dataset_id = zd.id WHERE {where} ORDER BY zs.top_md", params).fetchall()
    return [(float(row[0]), float(row[1])) for row in rows]


def build_crossplot_query(x_curve_id: str, y_curve_id: str, color_curve_id: str | None, filters: list[dict], depth_from: float | None, depth_to: float | None, well_id: str, conn: duckdb.DuckDBPyConnection, zone_dataset_name: str | None = None, zone_names: list[str] | None = None, dataset_ids: list[str] | None = None) -> QueryResult:
    select_parts, select_params = ["cd_x.depth AS depth", "cd_x.value AS x", "cd_y.value AS y"], []
    joins, join_params = [nearest_depth_join("cd_y", "JOIN")], [y_curve_id, DEPTH_MATCH_TOLERANCE, DEPTH_MATCH_TOLERANCE]
    where_parts, where_params = ["cd_x.curve_id = ?", "cd_x.quality_flag < 3", "cd_y.quality_flag < 3", "cd_x.value IS NOT NULL", "cd_y.value IS NOT NULL"], [x_curve_id]
    if color_curve_id: joins.append(nearest_depth_join("cd_c", "LEFT JOIN")); join_params.extend([color_curve_id, DEPTH_MATCH_TOLERANCE, DEPTH_MATCH_TOLERANCE]); select_parts.append("CASE WHEN cd_c.quality_flag < 3 AND cd_c.value IS NOT NULL THEN cd_c.value ELSE NULL END AS c")
    else: select_parts.append("NULL AS c")
    if depth_from is not None: where_parts.append("cd_x.depth >= ?"); where_params.append(depth_from)
    if depth_to is not None: where_parts.append("cd_x.depth <= ?"); where_params.append(depth_to)
    if zone_dataset_name:
        ranges = zone_ranges(conn, well_id, zone_dataset_name, zone_names or [])
        where_parts.append("FALSE" if not ranges else f"({' OR '.join(['(cd_x.depth BETWEEN ? AND ?)'] * len(ranges))})")
        for start, stop in ranges: where_params.extend([start, stop])
    filter_meta: list[FilterMeta] = []
    for filter_obj in filters:
        meta = build_filter_expression(filter_obj, well_id, conn, select_parts, select_params, joins, join_params, dataset_ids)
        if meta.column is not None: meta.column_index = len(select_parts) - 1
        filter_meta.append(meta)
    sql = f"SELECT {', '.join(select_parts)} FROM curve_data cd_x {' '.join(joins)} WHERE {' AND '.join(where_parts)} ORDER BY cd_x.depth"
    return sql, [*select_params, *join_params, *where_params], filter_meta


def nearest_depth_join(alias: str, join_type: str) -> str:
    asof_keyword = "ASOF LEFT JOIN" if join_type == "LEFT JOIN" else "ASOF JOIN"
    return f"""{asof_keyword} (
        SELECT depth, value, quality_flag
        FROM curve_data
        WHERE curve_id = ?
        ORDER BY depth
    ) {alias} ON {alias}.depth <= cd_x.depth + ? AND ABS({alias}.depth - cd_x.depth) <= ?"""


def extract_points(rows: list[tuple], filter_meta: list[FilterMeta]) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray, np.ndarray, list[list[str]]]:
    data = np.array(rows, dtype=object); depths, x_arr, y_arr, c_arr = data[:, 0].astype(float), data[:, 1].astype(float), data[:, 2].astype(float), data[:, 3]
    pass_columns = {meta.column: coerce_bool_array(data[:, meta.column_index]) for meta in filter_meta if meta.column and meta.column_index is not None and len(data[0]) > 4}
    passes, matched = evaluate_filter_stack(filter_meta, pass_columns, len(depths))
    return depths, x_arr, y_arr, c_arr, passes, matched if len(matched) else []
