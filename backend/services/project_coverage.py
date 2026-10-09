"""Project coverage matrix from committed rollups and active datasets.

Curve families and validity counts come from stamped rollups; active dataset
ranges are included so consumers can bound the full well interval without
scanning curve_data.
"""
from __future__ import annotations

from typing import Any
_INTERVAL_CACHE: dict[tuple[int, str], dict[str, list[list[float]]]] = {}


def invalidate_coverage_intervals(well_id: str | None = None) -> None:
    if well_id is None:
        _INTERVAL_CACHE.clear()
        return
    for key in tuple(_INTERVAL_CACHE):
        if key[1] == well_id:
            _INTERVAL_CACHE.pop(key, None)


def get_project_coverage(conn: Any, well_id: str | None = None) -> dict[str, Any]:
    filt = "AND c.well_id = ?" if well_id else ""
    args = [well_id] if well_id else []
    cells = conn.execute(
        "SELECT c.well_id, w.well_name,"
        " COALESCE(c.family, 'OTHER') AS family,"
        " COUNT(*) AS curves,"
        " MIN(c.depth_from) AS depth_from, MAX(c.depth_to) AS depth_to,"
        " COALESCE(SUM(c.valid_count), 0) AS valid,"
        " COALESCE(SUM(c.total_count), 0) AS total"
        " FROM curves c JOIN wells w ON w.well_id = c.well_id"
        " WHERE c.is_active = TRUE"
        f" {filt}"
        " GROUP BY c.well_id, w.well_name, COALESCE(c.family, 'OTHER')"
        " ORDER BY w.well_name, family",
        args,
    ).fetchall()
    wells: dict[str, dict] = {}
    for wid, wname, family, curves, dfrom, dto, valid, total in cells:
        well = wells.setdefault(str(wid), {
            "well_id": str(wid), "well_name": wname,
            "depth_from": None, "depth_to": None,
            "curve_count": 0, "families": [],
            "datasets": [],
        })
        well["curve_count"] += int(curves)
        well["depth_from"] = dfrom if well["depth_from"] is None else min(well["depth_from"], dfrom)
        well["depth_to"] = dto if well["depth_to"] is None else max(well["depth_to"], dto)
        well["families"].append({
            "family": family,
            "curves": int(curves),
            "depth_from": dfrom, "depth_to": dto,
            "valid": int(valid), "total": int(total),
            "pct_valid": round(100.0 * valid / total, 1) if total else 0.0,
        })
    dataset_filter = "AND d.well_id = ?" if well_id else ""
    dataset_args = [well_id] if well_id else []
    dataset_rows = conn.execute(
        "SELECT d.well_id, w.well_name, d.dataset_id, d.dataset_name, d.dataset_type,"
        " d.depth_from, d.depth_to"
        " FROM datasets d JOIN wells w ON w.well_id = d.well_id"
        " WHERE d.is_active = TRUE"
        f" {dataset_filter}"
        " ORDER BY w.well_name, d.depth_from, d.dataset_id",
        dataset_args,
    ).fetchall()
    for wid, wname, dataset_id, dataset_name, dataset_type, dfrom, dto in dataset_rows:
        well = wells.setdefault(str(wid), {
            "well_id": str(wid), "well_name": wname,
            "depth_from": None, "depth_to": None,
            "curve_count": 0, "families": [], "datasets": [],
        })
        well["datasets"].append({
            "dataset_id": str(dataset_id), "dataset_name": dataset_name,
            "dataset_type": dataset_type, "depth_from": dfrom, "depth_to": dto,
        })
        if dfrom is not None:
            well["depth_from"] = dfrom if well["depth_from"] is None else min(well["depth_from"], dfrom)
        if dto is not None:
            well["depth_to"] = dto if well["depth_to"] is None else max(well["depth_to"], dto)
    result: dict[str, Any] = {"wells": list(wells.values())}
    if well_id:
        result["curves"] = _curve_detail(conn, well_id)
    return result


def _valid_intervals_by_curve(conn: Any, well_id: str) -> dict[str, list[list[float]]]:
    cache_key = (id(conn), well_id)
    cached = _INTERVAL_CACHE.get(cache_key)
    if cached is not None:
        return cached
    rows = conn.execute(
        "SELECT c.curve_id, cd.depth, c.sample_rate"
        " FROM curves c JOIN curve_data cd ON cd.curve_id = c.curve_id"
        " WHERE c.well_id = ? AND c.is_active = TRUE AND cd.quality_flag = 0"
        " ORDER BY c.curve_id, cd.depth",
        [well_id],
    ).fetchall()
    depths_by_curve: dict[str, list[float]] = {}
    declared_step: dict[str, float | None] = {}
    for curve_id, depth, sample_rate in rows:
        key = str(curve_id)
        depths_by_curve.setdefault(key, []).append(float(depth))
        if key not in declared_step:
            declared_step[key] = (
                float(sample_rate) if sample_rate is not None and float(sample_rate) > 0 else None
            )
    intervals: dict[str, list[list[float]]] = {}
    for curve_id, depths in depths_by_curve.items():
        # No loader stamps sample_rate today, so the gap step comes from the
        # data itself (median sample spacing). Without this every curve
        # collapses to one spanning interval and depth gaps render as covered.
        step = declared_step[curve_id] or _median_step(depths)
        start = depths[0]
        previous = depths[0]
        for depth in depths[1:]:
            if step > 0 and depth - previous > step * 1.5:
                intervals.setdefault(curve_id, []).append([round(start, 3), round(previous, 3)])
                start = depth
            previous = depth
        intervals.setdefault(curve_id, []).append([round(start, 3), round(previous, 3)])
    _INTERVAL_CACHE[cache_key] = intervals
    return intervals


def _median_step(depths: list[float]) -> float:
    if len(depths) < 2:
        return 0.0
    steps = sorted(depths[i + 1] - depths[i] for i in range(len(depths) - 1))
    mid = len(steps) // 2
    if len(steps) % 2:
        return steps[mid]
    return (steps[mid - 1] + steps[mid]) / 2.0


def _curve_detail(conn: Any, well_id: str) -> list[dict[str, Any]]:
    valid_intervals = _valid_intervals_by_curve(conn, well_id)
    rows = conn.execute(
        "SELECT c.curve_id, c.curve_name, COALESCE(c.family, 'OTHER'), c.unit,"
        " c.depth_from, c.depth_to, c.point_count,"
        " COALESCE(c.valid_count, 0), COALESCE(c.total_count, 0),"
        " COALESCE(d.dataset_name, ''), d.source_file_id,"
        " COALESCE(vf.file_name, ''), COALESCE(vf.file_type, ''),"
        " d.depth_from, d.depth_to"
        " FROM curves c"
        " JOIN datasets d ON d.dataset_id = c.dataset_id"
        " LEFT JOIN vault_files vf ON vf.file_id = d.source_file_id"
        " WHERE c.well_id = ? AND c.is_active = TRUE"
        " ORDER BY c.family, c.curve_name",
        [well_id],
    ).fetchall()
    return [{
        "curve_id": curve_id, "curve_name": name, "family": family, "unit": unit,
        "depth_from": dfrom, "depth_to": dto, "point_count": points,
        "valid": valid, "total": total,
        "pct_valid": round(100.0 * valid / total, 1) if total else 0.0,
        "valid_intervals": valid_intervals.get(str(curve_id), []),
        "dataset_name": dataset_name, "source_file_id": source_file_id,
        "source_file": source_file, "file_type": file_type,
        "source_depth_from": source_dfrom, "source_depth_to": source_dto,
    } for curve_id, name, family, unit, dfrom, dto, points, valid, total, dataset_name, source_file_id, source_file, file_type, source_dfrom, source_dto in rows]
