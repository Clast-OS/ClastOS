from __future__ import annotations

from typing import Any, Dict, List

from services.workflow_scope_helpers import build_curve, curve_match


def matched_curves(conn, well_id: str, query: Dict[str, Any]) -> List[Dict[str, Any]]:
    datasets = conn.execute(
        "SELECT dataset_id, dataset_name, dataset_type FROM datasets "
        "WHERE well_id = ? AND is_active = TRUE ORDER BY dataset_name",
        [well_id],
    ).fetchall()
    curves: List[Dict[str, Any]] = []
    for dataset_id, dataset_name, dataset_type in datasets:
        dq = query.get("datasets", {})
        if dq.get("name_in") and dataset_name not in dq["name_in"]:
            continue
        if dq.get("type_in") and dataset_type not in dq["type_in"]:
            continue
        if dq.get("name_like") and dq["name_like"].lower() not in dataset_name.lower():
            continue
        curves.extend(dataset_curves(conn, dataset_id, dataset_name, query.get("curves", {})))
    return curves


def dataset_curves(conn, dataset_id: str, dataset_name: str, query: Dict[str, Any]) -> List[Dict[str, Any]]:
    rows = conn.execute(
        "SELECT c.curve_id, c.well_id, c.curve_name, c.point_count, "
        "COALESCE((SELECT standard_mnemonic FROM aliases a "
        "WHERE UPPER(a.original_name)=UPPER(c.curve_name) OR UPPER(a.mnemonic)=UPPER(c.curve_name) LIMIT 1), c.curve_name), "
        "COALESCE((SELECT quantity_type FROM aliases a "
        "WHERE UPPER(a.original_name)=UPPER(c.curve_name) OR UPPER(a.mnemonic)=UPPER(c.curve_name) LIMIT 1), '') "
        "FROM curves c WHERE c.dataset_id = ? AND c.is_active = TRUE",
        [dataset_id],
    ).fetchall()
    return [build_curve(row, dataset_id, dataset_name) for row in rows if curve_match(row, query)]


def scope_intervals(conn, well_id: str, query: Dict[str, Any]) -> List[Dict[str, Any]]:
    if query.get("zone_mode") != "zones":
        return []
    names = query.get("zone_names") or query.get("zones", {}).get("names") or []
    if not names:
        return []
    rows = conn.execute(
        "SELECT formation_name, top_depth_md, base_depth_md FROM formation_tops "
        "WHERE well_id = ? AND is_active = TRUE",
        [well_id],
    ).fetchall()
    return [{"name": r[0], "top_md": r[1], "base_md": r[2]} for r in rows if r[0] in names]
