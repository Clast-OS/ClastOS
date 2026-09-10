from __future__ import annotations

from collections import defaultdict

import duckdb
import numpy as np

from .crossplot_filters_eval import coerce_bool_array, evaluate_filter_stack
from .crossplot_filters_query import build_filter_expression
from .crossplot_queries import zone_ranges
from .crossplot_resolution import resolve_curve_for_well
from .crossplot_types import FilterMeta
from .crossplot_utils import range_values

WELL_PALETTE = ["#10B981", "#3B82F6", "#F59E0B", "#EF4444", "#8B5CF6", "#06B6D4", "#EC4899", "#84CC16"]


def get_histogram_data(
    conn: duckdb.DuckDBPyConnection,
    well_ids: list[str],
    curve: str,
    filters: list[dict],
    dataset_ids: list[str] | None = None,
    depth_from: float | None = None,
    depth_to: float | None = None,
    zone_dataset_name: str | None = None,
    zone_names: list[str] | None = None,
    bins: int = 50,
    x_min: float | None = None,
    x_max: float | None = None,
    x_log: bool = False,
    group_mode: str = "well",
    normalize: str = "count",
) -> dict:
    ambiguous: list[dict] = []
    groups_meta: dict[str, dict] = {}
    grouped_values: dict[str, list[float]] = defaultdict(list)
    all_values: list[float] = []
    domain_values: list[float] = []
    all_depths: list[float] = []
    total_points = 0
    filtered_points = 0
    dataset_scope = dataset_ids or []
    normalized_group_mode = group_mode if group_mode in {"well", "combined"} else "well"
    normalized_mode = normalize if normalize in {"count", "percent"} else "count"
    for index, well_id in enumerate(well_ids):
        match, candidates = resolve_curve_for_well(conn, well_id, curve, dataset_scope)
        if candidates and len(candidates) > 1:
            ambiguous.append({
                "well_id": well_id,
                "term": curve,
                "candidates": [candidate.__dict__ for candidate in candidates],
            })
        if not match:
            continue
        well_row = conn.execute("SELECT well_name FROM wells WHERE well_id = ?", [well_id]).fetchone()
        well_name = well_row[0] if well_row else well_id
        group_id = well_id if normalized_group_mode == "well" else "combined"
        if group_id not in groups_meta:
            groups_meta[group_id] = {
                "group_id": group_id,
                "label": well_name if normalized_group_mode == "well" else "Combined",
                "well_id": well_id if normalized_group_mode == "well" else None,
                "well_name": well_name if normalized_group_mode == "well" else None,
                "dataset_id": match.dataset_id if normalized_group_mode == "well" else None,
                "curve": {
                    "curve_id": match.curve_id,
                    "curve_name": match.curve_name,
                    "unit": match.unit,
                    "resolved_via": match.resolved_via,
                },
                "color_assigned": WELL_PALETTE[index % len(WELL_PALETTE)],
                "sample_count": 0,
            }
        sql, params, filter_meta = build_histogram_query(
            conn,
            well_id,
            match.curve_id,
            filters,
            dataset_scope,
            depth_from,
            depth_to,
            zone_dataset_name,
            zone_names or [],
        )
        rows = conn.execute(sql, params).fetchall()
        if not rows:
            continue
        depths, values, passes = extract_histogram_rows(rows, filter_meta)
        total_points += len(values)
        filtered_points += int((~passes).sum())
        all_depths.extend(depths.tolist())
        visible_values = values[passes]
        if x_log:
            visible_values = visible_values[visible_values > 0]
        domain_values.extend(visible_values.tolist())
        if x_min is not None:
            visible_values = visible_values[visible_values >= x_min]
        if x_max is not None:
            visible_values = visible_values[visible_values <= x_max]
        if visible_values.size == 0:
            continue
        group_values = visible_values.tolist()
        grouped_values[group_id].extend(group_values)
        groups_meta[group_id]["sample_count"] += len(group_values)
        all_values.extend(group_values)
    groups = [group for group in groups_meta.values() if group["sample_count"] > 0]
    edges = build_bin_edges(all_values, bins, x_log, x_min, x_max)
    histogram_bins = build_histogram_bins(edges, grouped_values, normalized_mode)
    return {
        "groups": groups,
        "bins": histogram_bins,
        "stats": build_stats(all_values, total_points, filtered_points, all_depths),
        "ambiguous_matches": ambiguous,
        "x_range": range_values(all_values),
        "domain_x_range": range_values(domain_values),
        "depth_range": range_values(all_depths),
    }


def build_histogram_query(
    conn: duckdb.DuckDBPyConnection,
    well_id: str,
    curve_id: str,
    filters: list[dict],
    dataset_ids: list[str] | None,
    depth_from: float | None,
    depth_to: float | None,
    zone_dataset_name: str | None,
    zone_names: list[str],
) -> tuple[str, list[object], list[FilterMeta]]:
    select_parts: list[str] = ["cd_x.depth AS depth", "cd_x.value AS value"]
    select_params: list[object] = []
    joins: list[str] = []
    join_params: list[object] = []
    where_parts: list[str] = ["cd_x.curve_id = ?", "cd_x.quality_flag < 3", "cd_x.value IS NOT NULL"]
    where_params: list[object] = [curve_id]
    if depth_from is not None:
        where_parts.append("cd_x.depth >= ?")
        where_params.append(depth_from)
    if depth_to is not None:
        where_parts.append("cd_x.depth <= ?")
        where_params.append(depth_to)
    if zone_dataset_name:
        ranges = zone_ranges(conn, well_id, zone_dataset_name, zone_names)
        where_parts.append("FALSE" if not ranges else f"({' OR '.join(['(cd_x.depth BETWEEN ? AND ?)'] * len(ranges))})")
        for start, stop in ranges:
            where_params.extend([start, stop])
    filter_meta: list[FilterMeta] = []
    for filter_obj in filters:
        meta = build_filter_expression(filter_obj, well_id, conn, select_parts, select_params, joins, join_params, dataset_ids)
        if meta.column is not None:
            meta.column_index = len(select_parts) - 1
        filter_meta.append(meta)
    sql = f"SELECT {', '.join(select_parts)} FROM curve_data cd_x {' '.join(joins)} WHERE {' AND '.join(where_parts)} ORDER BY cd_x.depth"
    return sql, [*select_params, *join_params, *where_params], filter_meta


def extract_histogram_rows(
    rows: list[tuple],
    filter_meta: list[FilterMeta],
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    data = np.array(rows, dtype=object)
    depths = data[:, 0].astype(float)
    values = data[:, 1].astype(float)
    pass_columns = {
        meta.column: coerce_bool_array(data[:, meta.column_index])
        for meta in filter_meta
        if meta.column and meta.column_index is not None and len(data[0]) > 2
    }
    passes, _ = evaluate_filter_stack(filter_meta, pass_columns, len(depths))
    return depths, values, passes


def build_bin_edges(
    values: list[float],
    bins: int,
    x_log: bool,
    x_min: float | None,
    x_max: float | None,
) -> np.ndarray:
    if not values:
        return np.array([])
    min_value = x_min if x_min is not None else min(values)
    max_value = x_max if x_max is not None else max(values)
    if x_log:
        if min_value == max_value:
            min_value *= 0.99
            max_value *= 1.01
        return np.logspace(np.log10(min_value), np.log10(max_value), bins + 1)
    if min_value == max_value:
        delta = max(abs(min_value) * 0.01, 1e-6)
        min_value -= delta
        max_value += delta
    return np.linspace(min_value, max_value, bins + 1)


def build_histogram_bins(
    edges: np.ndarray,
    grouped_values: dict[str, list[float]],
    normalize: str,
) -> list[dict]:
    if edges.size == 0:
        return []
    group_counts = {group_id: np.histogram(np.array(values, dtype=float), bins=edges)[0] for group_id, values in grouped_values.items()}
    group_totals = {group_id: max(int(counts.sum()), 1) for group_id, counts in group_counts.items()}
    payload: list[dict] = []
    for index in range(len(edges) - 1):
        counts_payload = {}
        total_count = 0
        total_value = 0.0
        for group_id, counts in group_counts.items():
            count = int(counts[index])
            value = float(count if normalize == "count" else (count / group_totals[group_id]) * 100.0)
            counts_payload[group_id] = {"count": count, "value": value}
            total_count += count
            total_value += value
        payload.append({
            "bin_start": float(edges[index]),
            "bin_end": float(edges[index + 1]),
            "total_count": total_count,
            "total_value": total_value,
            "groups": counts_payload,
        })
    return payload


def build_stats(
    values: list[float],
    total_points: int,
    filtered_points: int,
    depths: list[float],
) -> dict:
    if not values:
        return {
            "total_points": total_points,
            "visible_points": 0,
            "filtered_points": filtered_points,
            "min": None,
            "max": None,
            "mean": None,
            "p10": None,
            "p50": None,
            "p90": None,
            "depth_range": range_values(depths),
        }
    array = np.array(values, dtype=float)
    return {
        "total_points": total_points,
        "visible_points": int(array.size),
        "filtered_points": filtered_points,
        "min": float(array.min()),
        "max": float(array.max()),
        "mean": float(array.mean()),
        "p10": float(np.percentile(array, 10)),
        "p50": float(np.percentile(array, 50)),
        "p90": float(np.percentile(array, 90)),
        "depth_range": range_values(depths),
    }
