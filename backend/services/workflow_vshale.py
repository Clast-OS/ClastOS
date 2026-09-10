from __future__ import annotations

from typing import Any

import numpy as np

from petrophysics.equations.vshale import METHODS
from petrophysics.equations.vshale.base import normalize_igr
from services.workflow_vshale_endpoints import resolve_endpoint, row_config, stats


def compute_vshale(
    conn, scope: dict[str, Any], config: dict[str, Any]
) -> list[dict[str, Any]]:
    resolved = scope.get("resolved") or []
    if resolved:
        return [_compute_single(conn, row, config) for row in resolved]
    # Legacy single-well scope dict
    return [_compute_single(conn, scope, config)]


def _compute_single(
    conn, primary: dict[str, Any], config: dict[str, Any]
) -> dict[str, Any]:
    curve_id = primary["curve_id"]
    well_id = primary["well_id"]
    well_name = primary.get("well_name", "")
    dataset_id = primary["dataset_id"]
    # New format uses "zones"; legacy uses "intervals"
    intervals = primary.get("zones") or primary.get("intervals") or []

    rows = conn.execute(
        "SELECT depth, value, quality_flag FROM curve_data WHERE curve_id = ? ORDER BY depth",
        [curve_id],
    ).fetchall()
    depths = np.array([row[0] for row in rows], dtype=float)
    values = np.array(
        [row[1] if row[2] < 3 and row[1] is not None else np.nan for row in rows],
        dtype=float,
    )
    valid = np.isfinite(values)
    zone_mask = _zone_mask(depths, intervals)
    end_mask = (
        valid
        if config.get("zone_clipping") == "none" or not zone_mask.any()
        else valid & zone_mask
    )
    if not np.any(end_mask):
        zs = "; ".join(f"{i.get('zone_name','?')}:{i.get('top_md','?')}-{i.get('base_md','?')}" for i in intervals[:3])
        raise ValueError(f"No valid GR samples for {well_name!r}. Depth: {float(depths[0]):.0f}-{float(depths[-1]):.0f}. Zones: [{zs}]")
    current = row_config(config, primary)
    current_stats = stats(values[end_mask])
    gr_min = resolve_endpoint("min", current, current_stats, current_stats)
    gr_max = resolve_endpoint("max", current, current_stats, current_stats)
    if gr_max <= gr_min:
        raise ValueError(f"GR max must be greater than GR min for well {well_name!r}.")
    method_name = str(current.get("method") or "linear")
    method = METHODS.get(method_name)
    if method is None:
        raise ValueError(f"Unknown Vshale method: {current.get('method')}")
    igr = normalize_igr(values, gr_min, gr_max)
    result = method(igr)
    if config.get("zone_clipping") == "output_masked" and zone_mask.any():
        result[~zone_mask] = np.nan
    return {
        "well_id": well_id,
        "dataset_id": dataset_id,
        "source_curve_id": curve_id,
        "curve_name": str(config.get("curveName") or "Vsh_GR"),
        "unit": "v/v",
        "depth": depths.tolist(),
        "value": result.tolist(),
        "summary": {
            "well_id": well_id,
            "well_name": well_name,
            "curve_id": curve_id,
            "method": method_name,
            "gr_min_used": gr_min,
            "gr_max_used": gr_max,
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
