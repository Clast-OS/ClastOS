"""Project coverage matrix, read from committed rollups.

One GROUP BY over curves — no curve_data scan at request time. Family,
valid/total counts are stamped at commit and backfilled in background,
so this endpoint is always fresh without invalidation.
"""
from __future__ import annotations

from typing import Any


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
    result: dict[str, Any] = {"wells": list(wells.values())}
    if well_id:
        result["curves"] = _curve_detail(conn, well_id)
    return result


def _curve_detail(conn: Any, well_id: str) -> list[dict[str, Any]]:
    rows = conn.execute(
        "SELECT curve_name, COALESCE(family, 'OTHER'), unit,"
        " depth_from, depth_to, point_count,"
        " COALESCE(valid_count, 0), COALESCE(total_count, 0)"
        " FROM curves WHERE well_id = ? AND is_active = TRUE"
        " ORDER BY family, curve_name",
        [well_id],
    ).fetchall()
    return [{
        "curve_name": name, "family": family, "unit": unit,
        "depth_from": dfrom, "depth_to": dto, "point_count": points,
        "valid": valid, "total": total,
        "pct_valid": round(100.0 * valid / total, 1) if total else 0.0,
    } for name, family, unit, dfrom, dto, points, valid, total in rows]
