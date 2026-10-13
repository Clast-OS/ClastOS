from __future__ import annotations

import duckdb

from .crossplot_queries import build_crossplot_query, extract_points
from .crossplot_resolution import resolve_curve_for_well
from .crossplot_utils import range_values

WELL_PALETTE = ["#10B981", "#3B82F6", "#F59E0B", "#EF4444", "#8B5CF6", "#06B6D4", "#EC4899", "#84CC16"]


def get_crossplot_data(conn: duckdb.DuckDBPyConnection, well_ids: list[str], x_curve: str, y_curve: str, color_curve: str | None, filters: list[dict], dataset_ids: list[str] | None = None, depth_from: float | None = None, depth_to: float | None = None, zone_dataset_name: str | None = None, zone_names: list[str] | None = None, max_points: int | None = None) -> dict:
    wells_meta, all_points, ambiguous = [], [], []
    total_points, x_values, y_values, c_values = 0, [], [], []
    filter_status: list[dict] = []
    well_names = {row[0]: row[1] for row in conn.execute(
        "SELECT well_id, well_name FROM wells WHERE well_id IN (" + ",".join("?" for _ in well_ids) + ")",
        well_ids,
    ).fetchall()} if well_ids else {}
    for index, well_id in enumerate(well_ids):
        dataset_scope = dataset_ids or []
        x_match, x_candidates = resolve_curve_for_well(conn, well_id, x_curve, dataset_scope); y_match, y_candidates = resolve_curve_for_well(conn, well_id, y_curve, dataset_scope)
        c_match, c_candidates = resolve_curve_for_well(conn, well_id, color_curve, dataset_scope) if color_curve else (None, [])
        for term, candidates in [(x_curve, x_candidates), (y_curve, y_candidates), (color_curve, c_candidates)]:
            if term and candidates and len(candidates) > 1: ambiguous.append({"well_id": well_id, "term": term, "candidates": [item.__dict__ for item in candidates]})
        if not x_match or not y_match: continue
        sql, params, filter_meta = build_crossplot_query(x_match.curve_id, y_match.curve_id, c_match.curve_id if c_match else None, filters, depth_from, depth_to, well_id, conn, zone_dataset_name, zone_names or [], dataset_scope)
        rows = conn.execute(sql, params).fetchall()
        if not rows: continue
        depths, x_arr, y_arr, c_arr, passes, matched = extract_points(rows, filter_meta)
        # Filter activity is resolved per well (curves may exist in one well
        # but not another). Inactive filters pass everything server-side, so
        # report that per well — the renderer must not treat them as matching
        # nothing, or histograms empty out while dimmed points remain visible.
        filter_status.extend({"well_id": well_id, "filter_id": meta.filter_id, "active": bool(meta.active)} for meta in filter_meta)
        well_name_value = well_names.get(well_id, well_id)
        wells_meta.append({"well_id": well_id, "well_name": well_name_value, "color_assigned": WELL_PALETTE[index % len(WELL_PALETTE)], "x_curve": {"curve_id": x_match.curve_id, "curve_name": x_match.curve_name, "unit": x_match.unit, "resolved_via": x_match.resolved_via}, "y_curve": {"curve_id": y_match.curve_id, "curve_name": y_match.curve_name, "unit": y_match.unit, "resolved_via": y_match.resolved_via}, "color_curve": {"curve_id": c_match.curve_id, "curve_name": c_match.curve_name, "unit": c_match.unit, "resolved_via": c_match.resolved_via} if c_match else None, "point_count": len(depths)})
        total_points += len(depths); x_values.extend(x_arr.tolist()); y_values.extend(y_arr.tolist()); c_values.extend([float(value) for value in c_arr if value is not None])
        if max_points is not None and total_points > max_points:
            raise ValueError(
                f"Crossplot matched {total_points} points (cap {max_points}). "
                "Narrow the depth interval, pick fewer wells, or add filters."
            )
        dataset_id = x_match.dataset_id if x_match.dataset_id == y_match.dataset_id else None
        all_points.extend({"well_id": well_id, "dataset_id": dataset_id, "depth": float(depths[i]), "x": float(x_arr[i]), "y": float(y_arr[i]), "c": float(c_arr[i]) if c_arr[i] is not None else None, "passes_filters": bool(passes[i]) if len(passes) else True, "matched_filters": matched[i] if matched else []} for i in range(len(depths)))
    return {"wells": wells_meta, "points": all_points, "total_points": total_points, "x_range": range_values(x_values), "y_range": range_values(y_values), "c_range": range_values(c_values), "ambiguous_matches": ambiguous, "filter_status": filter_status}
