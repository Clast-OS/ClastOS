from __future__ import annotations

from typing import Any

from services.curve_requirement_sql import measurement_expr, requirement_expr

# One active variable per well and mnemonic: duplicate versions never reach
# downstream nodes, audits, or plots. Latest wins by version, then load time
# (undated legacy rows sort last).
LATEST_CURVE_QUALIFY = """
          QUALIFY ROW_NUMBER() OVER (
            PARTITION BY w.well_id, UPPER(c.curve_name)
            ORDER BY COALESCE(c.version_number, 1) DESC, c.date_loaded DESC NULLS LAST, c.curve_id DESC
          ) = 1
"""


def selected_curve_rows(conn, selection: dict[str, Any], requirement: dict[str, Any]):
    axis = requirement.get("axis", "measurement")
    value = requirement.get("value", "")
    well_ids = selection.get("well_ids") or []
    curve_names = selection.get("curve_name_filter") or []
    dataset_names = selection.get("dataset_name_filter") or []
    if not well_ids or not curve_names or not value:
        return []
    params: list[Any] = [value, *well_ids, *curve_names]
    ds_filter = _dataset_filter(dataset_names, params)
    sql = f"""
        SELECT c.curve_id, c.curve_name, {measurement_expr("c")}, c.point_count,
               COALESCE(c.depth_from, 0.0), COALESCE(c.depth_to, 0.0),
               w.well_id, w.well_name,
               d.dataset_id, d.dataset_name, d.dataset_type
        FROM curves c
        JOIN datasets d ON c.dataset_id = d.dataset_id
        JOIN wells w ON d.well_id = w.well_id
        WHERE w.is_active = TRUE
          AND c.is_active = TRUE
          AND d.is_active = TRUE
          AND {requirement_expr(axis, "c")}
          AND w.well_id IN ({",".join("?" * len(well_ids))})
          AND c.curve_name IN ({",".join("?" * len(curve_names))})
          {ds_filter}
        {LATEST_CURVE_QUALIFY}
        ORDER BY w.well_name, d.dataset_name, c.curve_name
    """
    try:
        return conn.execute(sql, params).fetchall()
    except Exception as exc:
        raise RuntimeError("Failed to resolve workflow scope curves.") from exc


def selected_all_rows(conn, selection: dict[str, Any]):
    """Whole-database scope: every selected curve with no requirement filter.
    Well ids are required; an empty curve filter means all curves; the dataset
    filter stays optional. Powers connected-but-requirement-less Scope nodes
    (agnostic downstream like QC Audit) so they pass instead of blocking."""
    well_ids = selection.get("well_ids") or []
    curve_names = selection.get("curve_name_filter") or []
    dataset_names = selection.get("dataset_name_filter") or []
    if not well_ids:
        return []
    params: list[Any] = [*well_ids, *curve_names]
    curve_filter = f"AND c.curve_name IN ({','.join('?' * len(curve_names))})" if curve_names else ""
    ds_filter = _dataset_filter(dataset_names, params)
    sql = f"""
        SELECT c.curve_id, c.curve_name, {measurement_expr("c")}, c.point_count,
               COALESCE(c.depth_from, 0.0), COALESCE(c.depth_to, 0.0),
               w.well_id, w.well_name,
               d.dataset_id, d.dataset_name, d.dataset_type
        FROM curves c
        JOIN datasets d ON c.dataset_id = d.dataset_id
        JOIN wells w ON d.well_id = w.well_id
        WHERE w.is_active = TRUE
          AND c.is_active = TRUE
          AND d.is_active = TRUE
          AND w.well_id IN ({",".join("?" * len(well_ids))})
          {curve_filter}
          {ds_filter}
        {LATEST_CURVE_QUALIFY}
        ORDER BY w.well_name, d.dataset_name, c.curve_name
    """
    try:
        return conn.execute(sql, params).fetchall()
    except Exception as exc:
        raise RuntimeError("Failed to resolve workflow scope curves.") from exc


def selected_zone_map(conn, selection: dict[str, Any]) -> dict[str, list]:
    interval = selection.get("interval") or {}
    if interval.get("mode") != "zones":
        return {}
    zone_ids = interval.get("zone_ids") or []
    if not zone_ids:
        return {}
    try:
        rows = conn.execute(
            f"SELECT zs.id, zs.zone_name, zs.top_md, zs.base_md, zd.well_id "
            f"FROM zone_slots zs "
            f"JOIN zone_datasets zd ON zs.dataset_id = zd.id "
            f"WHERE zs.id IN ({','.join('?' * len(zone_ids))})",
            zone_ids,
        ).fetchall()
    except Exception as exc:
        raise RuntimeError("Failed to resolve workflow scope zones.") from exc
    zones: dict[str, list] = {}
    for row in rows:
        zones.setdefault(row[4], []).append(_zone(row))
    return zones


def _dataset_filter(names: list[str], params: list[Any]) -> str:
    if not names:
        return ""
    params.extend(names)
    return f"AND d.dataset_name IN ({','.join('?' * len(names))})"


def _zone(row) -> dict:
    return {
        "zone_id": row[0],
        "zone_name": row[1],
        "top_md": row[2],
        "base_md": row[3],
    }
