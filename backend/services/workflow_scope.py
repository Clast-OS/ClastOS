from __future__ import annotations

from typing import Any, Dict, List, Optional

from services.workflow_scope_helpers import pick_match, text_match
from services.workflow_scope_resolver import matched_curves, scope_intervals


def resolve_scope(conn, query: Dict[str, Any]) -> List[Dict[str, Any]]:
    wells = conn.execute(
        "SELECT well_id, well_name, field, operator, basin FROM wells "
        "WHERE is_active = TRUE ORDER BY well_name"
    ).fetchall()
    picked = [well for well in wells if _well_match(well, query.get("wells", {}))]
    return [_scope_payload(conn, well, query) for well in picked if _scope_payload(conn, well, query)]


def _well_match(row, query: Dict[str, Any]) -> bool:
    wid, name, field, operator, basin = row
    ids = query.get("ids") or []
    names = query.get("name_in") or []
    return (
        (not ids or wid in ids)
        and (not names or name in names)
        and pick_match(query.get("field_in"), field)
        and pick_match(query.get("operator_in"), operator)
        and pick_match(query.get("basin_in"), basin)
        and text_match(name, query.get("name_like"))
    )


def _scope_payload(conn, well, query: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    well_id, well_name, *_ = well
    curves = matched_curves(conn, well_id, query)
    if not curves:
        return None
    curve = max(curves, key=lambda item: item["point_count"])
    # Backward-compat: emit both `quantity_type` (legacy) and `measurement` (v1)
    return {
        "well_id": well_id,
        "well_name": well_name,
        "dataset_id": curve["dataset_id"],
        "dataset_name": curve["dataset_name"],
        "curve_id": curve["curve_id"],
        "curve_name": curve["curve_name"],
        "standard_mnemonic": curve["standard_mnemonic"],
        "quantity_type": curve.get("quantity_type"),
        "measurement": curve.get("measurement") or curve.get("quantity_type"),
        "intervals": scope_intervals(conn, well_id, query),
    }
