"""Curve metadata queries."""
from __future__ import annotations
from typing import Any, Dict

import duckdb
from database.display_defaults import get_display_defaults


def get_curves_for_well(
    conn: duckdb.DuckDBPyConnection, well_id: str,
) -> list[dict[str, Any]]:
    """Get all curves for a well with display defaults."""
    rows = conn.execute("""
        SELECT c.curve_id, c.curve_name, c.curve_name_original, c.unit, c.curve_type, c.measurement,
               c.depth_from, c.depth_to, c.point_count,
               (SELECT MIN(value) FROM curve_data WHERE curve_id = c.curve_id AND quality_flag != 3) as min_val,
               (SELECT MAX(value) FROM curve_data WHERE curve_id = c.curve_id AND quality_flag != 3) as max_val,
               (SELECT AVG(value) FROM curve_data WHERE curve_id = c.curve_id AND quality_flag != 3) as mean_val,
               d.depth_type, d.dataset_name
        FROM curves c JOIN datasets d ON d.dataset_id = c.dataset_id
        WHERE d.well_id = ? AND c.is_active = TRUE AND d.is_active = TRUE
        ORDER BY c.curve_name
    """, [well_id]).fetchall()
    group_colors: Dict[str, list[str]] = {}
    curves: list[dict[str, Any]] = []
    for row in rows:
        measurement = row[5]
        initial = get_display_defaults(conn, row[1], measurement=measurement)
        overlay = initial["overlay_group"]
        existing = group_colors.get(overlay, []) if overlay else []
        defaults = get_display_defaults(conn, row[1], existing, measurement=measurement)
        if overlay:
            group_colors.setdefault(overlay, []).append(defaults["color_hex"])
        curves.append({
            "curve_id": row[0],
            "curve_name": row[1],
            "curve_name_original": row[2],
            "unit": row[3],
            "curve_type": row[4],
            "measurement": row[5],
            "depth_from": float(row[6]),
            "depth_to": float(row[7]),
            "point_count": int(row[8]),
            "min_value": float(row[9]) if row[9] is not None else None,
            "max_value": float(row[10]) if row[10] is not None else None,
            "mean_value": float(row[11]) if row[11] is not None else None,
            "depth_type": row[12],
            "dataset_name": row[13],
            "pwls_property_id": defaults["pwls_property_id"],
            "quantity_type": defaults["quantity_type"],
            "display_defaults": defaults,
        })
    return curves
