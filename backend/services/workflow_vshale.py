from __future__ import annotations

from typing import Any

import numpy as np

from petrophysics.equations.vshale import METHODS
from petrophysics.equations.vshale.base import normalize_igr


def compute_vshale(conn, scope: dict[str, Any], config: dict[str, Any]) -> dict[str, Any]:
    # Contract v1 Bridge: handle new resolved[] shape vs legacy single-well shape
    if "resolved" in scope and len(scope["resolved"]) > 0:
        # For multi-well Vshale nodes, this would iterate; v1 linear Vshale 
        # still processes the first row as the primary scope for the result.
        primary = scope["resolved"][0]
        curve_id = primary["curve_id"]
        well_id = primary["well_id"]
        well_name = primary["well_name"]
        dataset_id = primary["dataset_id"]
        intervals = primary.get("zones") or []
    else:
        # Legacy/Single-well Fallback
        curve_id = scope["curve_id"]
        well_id = scope["well_id"]
        well_name = scope["well_name"]
        dataset_id = scope["dataset_id"]
        intervals = scope.get("intervals") or []

    rows = conn.execute(
        "SELECT depth, value, quality_flag FROM curve_data WHERE curve_id = ? ORDER BY depth",
        [curve_id],
    ).fetchall()
    depths = np.array([row[0] for row in rows], dtype=float)
    values = np.array([row[1] if row[2] < 3 and row[1] is not None else np.nan for row in rows], dtype=float)
    valid = np.isfinite(values)
    zone_mask = _zone_mask(depths, intervals)
    end_mask = valid if config.get("zone_clipping") == "none" or not zone_mask.any() else valid & zone_mask
    if not np.any(end_mask):
        raise ValueError("No GR samples available in the selected scope.")
    gr_min = float(config.get("gr_min") or np.nanpercentile(values[end_mask], 5))
    gr_max = float(config.get("gr_max") or np.nanpercentile(values[end_mask], 95))
    if gr_max <= gr_min:
        raise ValueError("GR max must be greater than GR min.")
    method = METHODS.get(str(config.get("method") or "linear"))
    if method is None:
        raise ValueError(f"Unknown Vshale method: {config.get('method')}")
    igr = normalize_igr(values, gr_min, gr_max)
    result = method(igr)
    if config.get("zone_clipping") == "output_masked" and zone_mask.any():
        result[~zone_mask] = np.nan
    return {
        "well_id": well_id,
        "dataset_id": dataset_id,
        "source_curve_id": curve_id,
        "curve_name": "VSH",
        "unit": "v/v",
        "depth": depths.tolist(),
        "value": result.tolist(),
        "summary": {
            "well_id": well_id, "well_name": well_name,
            "curve_id": curve_id, "method": config.get("method", "linear"),
            "gr_min_used": gr_min, "gr_max_used": gr_max,
            "point_count": int(np.isfinite(result).sum()),
        },
    }


def _zone_mask(depths: np.ndarray, intervals: list[dict[str, Any]]) -> np.ndarray:
    if not intervals:
        return np.zeros(depths.shape, dtype=bool)
    mask = np.zeros(depths.shape, dtype=bool)
    for interval in intervals:
        top = interval.get("top_md")
        base = interval.get("base_md")
        if top is None or base is None:
            continue
        mask |= (depths >= float(top)) & (depths <= float(base))
    return mask
