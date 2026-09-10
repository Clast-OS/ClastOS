"""Curve data queries."""
from __future__ import annotations
from typing import Any, Optional

import duckdb
from services.curve_downsampling import downsample_curve_rows
from services.curve_normalization import normalize_curve_values


def get_curve_data_by_id(
    conn: duckdb.DuckDBPyConnection, curve_id: str,
    depth_from: Optional[float], depth_to: Optional[float],
    max_points: int,
) -> dict[str, Any]:
    """Get curve data with optional depth range and downsampling."""
    curve_row = conn.execute("""
        SELECT c.curve_id, c.curve_name, c.unit, c.depth_from, c.depth_to,
               c.point_count, c.min_value, c.max_value
        FROM curves c WHERE c.curve_id = ? AND c.is_active = TRUE
    """, [curve_id]).fetchone()
    if curve_row is None:
        raise FileNotFoundError("Curve not found.")
    eff_from = float(depth_from) if depth_from is not None else float(curve_row[3])
    eff_to = float(depth_to) if depth_to is not None else float(curve_row[4])
    if eff_from > eff_to:
        raise ValueError("depth_from must be less than or equal to depth_to.")
    rows = conn.execute(
        "SELECT depth, value, quality_flag FROM curve_data WHERE curve_id = ? AND depth >= ? AND depth <= ? ORDER BY depth",
        [curve_id, eff_from, eff_to],
    ).fetchall()
    total = len(rows)
    sampled = total > max_points
    sampled_rows = downsample_curve_rows(rows, max_points) if sampled else rows
    depths, values, quality_flags, null_count = normalize_curve_values(sampled_rows)
    ratio = float(total) / float(len(sampled_rows)) if sampled and sampled_rows else 1.0
    return {
        "curve_id": curve_row[0],
        "curve_name": curve_row[1],
        "unit": curve_row[2],
        "depth_from": eff_from,
        "depth_to": eff_to,
        "depth": depths,
        "value": values,
        "quality_flags": quality_flags,
        "point_count": total,
        "min_value": float(curve_row[6]) if curve_row[6] is not None else None,
        "max_value": float(curve_row[7]) if curve_row[7] is not None else None,
        "null_count": null_count,
        "sampled": sampled,
        "sample_ratio": ratio,
    }


def get_well_depth_range(
    conn: duckdb.DuckDBPyConnection, well_id: str,
) -> dict[str, Any]:
    """Get depth range for a well."""
    row = conn.execute("""
        SELECT w.well_id, w.well_name, MIN(c.depth_from), MAX(c.depth_to),
               UPPER(p.unit_system), COUNT(DISTINCT c.curve_id)
        FROM wells w JOIN projects p ON p.project_id = w.project_id
        JOIN datasets d ON d.well_id = w.well_id
        JOIN curves c ON c.dataset_id = d.dataset_id
        WHERE w.well_id = ? AND w.is_active = TRUE AND d.is_active = TRUE AND c.is_active = TRUE
        GROUP BY w.well_id, w.well_name, p.unit_system
    """, [well_id]).fetchone()
    if row is None:
        raise FileNotFoundError("Well not found.")
    return {
        "well_id": row[0],
        "well_name": row[1],
        "depth_from": float(row[2]),
        "depth_to": float(row[3]),
        "unit_system": row[4],
        "primary_curve_count": int(row[5]),
    }
