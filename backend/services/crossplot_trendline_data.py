from __future__ import annotations

import duckdb
import numpy as np

from .crossplot_filters_eval import coerce_bool_array, evaluate_filter_stack
from .crossplot_queries import build_crossplot_query
from .crossplot_resolution import resolve_curve_for_well
from .crossplot_utils import parse_depths, selected_mask


def collect_trendline_points(conn: duckdb.DuckDBPyConnection, well_ids: list[str], dataset_ids: list[str], x_curve: str, y_curve: str, filters: list[dict], apply_to: str, depths: list[str] | None, zone_dataset_name: str | None, zone_names: list[str]) -> tuple[np.ndarray, np.ndarray, object | None, object | None]:
    all_x, all_y, depth_map, last_matches = [], [], parse_depths(depths), (None, None)
    for well_id in well_ids:
        x_match, _ = resolve_curve_for_well(conn, well_id, x_curve, dataset_ids); y_match, _ = resolve_curve_for_well(conn, well_id, y_curve, dataset_ids)
        if not x_match or not y_match: continue
        last_matches = (x_match, y_match); sql, params, filter_meta = build_crossplot_query(x_match.curve_id, y_match.curve_id, None, filters, None, None, well_id, conn, zone_dataset_name, zone_names)
        rows = conn.execute(sql, params).fetchall()
        if not rows: continue
        data = np.array(rows, dtype=object); x_arr, y_arr = data[:, 1].astype(float), data[:, 2].astype(float)
        if depths is not None:
            targets = depth_map.get(well_id, set()); mask = selected_mask(data[:, 0], targets) if targets else np.array([], dtype=bool)
            x_arr, y_arr = (x_arr[mask], y_arr[mask]) if len(mask) else (np.array([], dtype=float), np.array([], dtype=float))
        elif apply_to == "filtered" and filters and len(data[0]) > 4:
            columns = {meta.column: coerce_bool_array(data[:, meta.column_index]) for meta in filter_meta if meta.column and meta.column_index is not None}
            passes, _ = evaluate_filter_stack(filter_meta, columns, len(x_arr)); x_arr, y_arr = x_arr[passes.astype(bool)], y_arr[passes.astype(bool)]
        all_x.extend(x_arr.tolist()); all_y.extend(y_arr.tolist())
    if not all_x or not all_y: raise ValueError("No data available for trendline")
    return np.asarray(all_x, dtype=float), np.asarray(all_y, dtype=float), last_matches[0], last_matches[1]
