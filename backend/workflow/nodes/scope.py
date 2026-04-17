from __future__ import annotations

from typing import Any

from workflow.defs import NodeDef, PortDef
from services.workflow_scope import resolve_scope

DEFAULT_SKILL = "Resolve wells, datasets, and gamma-ray input curves from project scope."


def execute(conn, config, _inputs, _output_config):
    selection = config.get("selection")
    requirement = config.get("requirement")

    if selection and requirement:
        resolved = _resolve_oracle_selection(conn, selection, requirement)
        wells = list({r["well_id"]: r for r in resolved}.values())
        contract = {
            "contract_version": "1.0",
            "node": "scope",
            "requirement": requirement,
            "selection": selection,
            "resolved": resolved,
        }
        return {"wells": wells, "scope": contract}

    # Legacy fallback: old query-based config
    wells = resolve_scope(conn, config.get("query") or {})
    return {"wells": wells, "scope": wells[0] if len(wells) == 1 else None}


def _resolve_oracle_selection(
    conn, selection: dict[str, Any], requirement: dict[str, Any]
) -> list[dict[str, Any]]:
    """Expand oracle name-filter selection into concrete ResolvedScopeRow dicts."""
    axis = requirement.get("axis", "measurement")
    value = requirement.get("value", "")

    well_ids = selection.get("well_ids") or []
    curve_name_filter = selection.get("curve_name_filter") or []
    dataset_name_filter = selection.get("dataset_name_filter") or []

    if not well_ids or not curve_name_filter or not value:
        return []

    well_ph = ",".join("?" * len(well_ids))
    curve_ph = ",".join("?" * len(curve_name_filter))

    params: list[Any] = [value, *well_ids, *curve_name_filter]

    ds_filter = ""
    if dataset_name_filter:
        ds_ph = ",".join("?" * len(dataset_name_filter))
        ds_filter = f"AND d.dataset_name IN ({ds_ph})"
        params.extend(dataset_name_filter)

    requirement_sql = (
        "COALESCE(c.measurement, "
        "(SELECT quantity_type FROM aliases a "
        "WHERE UPPER(a.original_name)=UPPER(c.curve_name) "
        "OR UPPER(a.mnemonic)=UPPER(c.curve_name) "
        "OR UPPER(a.standard_mnemonic)=UPPER(c.curve_name) "
        "LIMIT 1), '') = ?"
        if axis == "measurement"
        else
        "COALESCE((SELECT standard_mnemonic FROM aliases a "
        "WHERE UPPER(a.original_name)=UPPER(c.curve_name) "
        "OR UPPER(a.mnemonic)=UPPER(c.curve_name) "
        "OR UPPER(a.standard_mnemonic)=UPPER(c.curve_name) "
        "LIMIT 1), c.curve_name) = ?"
    )

    sql = f"""
        SELECT c.curve_id, c.curve_name, c.measurement, c.point_count,
               COALESCE(c.depth_from, 0.0), COALESCE(c.depth_to, 0.0),
               w.well_id, w.well_name,
               d.dataset_id, d.dataset_name
        FROM curves c
        JOIN datasets d ON c.dataset_id = d.dataset_id
        JOIN wells w ON d.well_id = w.well_id
        WHERE w.is_active = TRUE
          AND {requirement_sql}
          AND w.well_id IN ({well_ph})
          AND c.curve_name IN ({curve_ph})
          {ds_filter}
        ORDER BY w.well_name, d.dataset_name, c.curve_name
    """

    rows = conn.execute(sql, params).fetchall()

    # Resolve zones if interval mode is 'zones'
    interval = selection.get("interval") or {}
    zones_per_well: dict[str, list] = {}
    if interval.get("mode") == "zones":
        zone_ids = interval.get("zone_ids") or []
        if zone_ids:
            zone_ph = ",".join("?" * len(zone_ids))
            zone_rows = conn.execute(
                f"SELECT zs.id, zs.zone_name, zs.top_md, zs.base_md, zd.well_id "
                f"FROM zone_slots zs "
                f"JOIN zone_datasets zd ON zs.dataset_id = zd.id "
                f"WHERE zs.id IN ({zone_ph})",
                zone_ids,
            ).fetchall()
            for zr in zone_rows:
                wid = zr[4]
                if wid not in zones_per_well:
                    zones_per_well[wid] = []
                zones_per_well[wid].append({
                    "zone_id": zr[0], "zone_name": zr[1], "top_md": zr[2], "base_md": zr[3],
                })

    resolved = []
    for r in rows:
        well_id = r[6]
        resolved.append({
            "curve_id": r[0],
            "curve_name": r[1],
            "measurement": r[2],
            "point_count": r[3],
            "depth_range_md": [r[4], r[5]],
            "well_id": well_id,
            "well_name": r[7],
            "dataset_id": r[8],
            "dataset_name": r[9],
            "zones": zones_per_well.get(well_id, []),
        })

    return resolved


NODE = NodeDef(
    type="scope",
    inputs=(),
    outputs=(PortDef("wells", "scope_list"), PortDef("scope", "scope")),
    default_skill=DEFAULT_SKILL,
    execute=execute,
)
