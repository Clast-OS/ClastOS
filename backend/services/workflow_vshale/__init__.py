from __future__ import annotations

from typing import Any

import numpy as np

from petrophysics.equations.vshale import METHODS
from petrophysics.equations.vshale.base import normalize_igr
from services.workflow_vshale_endpoints import resolve_endpoint, row_config, stats, zone_config, zone_override

from .scope_rows import vshale_scope_rows
from .zone_mask import build_zone_mask


def compute_vshale(
    conn, scope: dict[str, Any], config: dict[str, Any]
) -> list[dict[str, Any]]:
    return [_compute_single(conn, row, config) for row in vshale_scope_rows(scope, config)]


def _compute_single(
    conn, primary: dict[str, Any], config: dict[str, Any]
) -> dict[str, Any]:
    curve_id = primary["curve_id"]
    well_id = primary["well_id"]
    well_name = primary.get("well_name", "")
    dataset_id = primary["dataset_id"]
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
    zone_mask = build_zone_mask(depths, intervals)
    end_mask = (
        valid
        if config.get("zone_clipping") == "none" or not zone_mask.any()
        else valid & zone_mask
    )
    if not np.any(end_mask):
        raise ValueError(
            f"No GR samples available in the selected scope for well {well_name!r}."
        )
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
    zone_details = _apply_zone_overrides(
        depths, values, valid, intervals, config, well_id, well_name, current_stats, result
    )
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
            "zone_details": zone_details,
        },
    }


def _apply_zone_overrides(
    depths: np.ndarray,
    values: np.ndarray,
    valid: np.ndarray,
    intervals: list[dict[str, Any]],
    config: dict[str, Any],
    well_id: str,
    well_name: str,
    well_stats: dict[str, float] | None,
    result: np.ndarray,
) -> list[dict[str, Any]]:
    """Recompute overridden zone segments in place.

    Each zone carrying an explicit `endpoint_overrides` patch is
    recomputed with its own effective config and zone-local endpoint
    stats (the same numbers its preview row displays). Zones without a
    patch keep the well-level computation, so runs without overrides
    are numerically identical to the unsegmented path. Later zones win
    on overlapping depths, in interval order.
    """
    details: list[dict[str, Any]] = []
    pending: list[tuple[np.ndarray, np.ndarray, dict[str, Any]]] = []
    for zone in intervals:
        zone_id = zone.get("zone_id")
        if not zone_id or not zone_override(config, well_id, str(zone_id)):
            continue
        zone_name = str(zone.get("zone_name") or zone_id)
        seg_cfg = zone_config(config, well_id, str(zone_id))
        seg = build_zone_mask(depths, [zone])
        seg_stats = stats(values[valid & seg])
        try:
            seg_min = resolve_endpoint("min", seg_cfg, seg_stats, well_stats)
            seg_max = resolve_endpoint("max", seg_cfg, seg_stats, well_stats)
            if seg_max <= seg_min:
                raise ValueError(f"GR max must be greater than GR min for well {well_name!r}.")
            seg_method_name = str(seg_cfg.get("method") or "linear")
            seg_method = METHODS.get(seg_method_name)
            if seg_method is None:
                raise ValueError(f"Unknown Vshale method: {seg_cfg.get('method')}")
        except ValueError as exc:
            raise ValueError(f"{exc} (zone {zone_name!r})") from exc
        seg_result = seg_method(normalize_igr(values, seg_min, seg_max))
        pending.append((seg, seg_result, {
            "key": f"{well_id}:{zone_id}",
            "zone_name": zone_name,
            "method": seg_method_name,
            "gr_min_used": seg_min,
            "gr_max_used": seg_max,
        }))
    for seg, seg_result, meta in pending:
        result[seg] = seg_result[seg]
    for seg, _seg_result, meta in pending:
        details.append({**meta, "point_count": int(np.isfinite(result[seg]).sum())})
    return details
