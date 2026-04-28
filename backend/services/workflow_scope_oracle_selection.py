from __future__ import annotations

from typing import Any

from services.workflow_scope_oracle_query import selected_curve_rows, selected_zone_map


def resolve_oracle_scope(
    conn, selection: dict[str, Any], requirements: list[dict[str, Any]]
) -> dict[str, Any]:
    zones = selected_zone_map(conn, selection)
    resolved = []
    seen: set[tuple[str, int]] = set()
    for idx, requirement in enumerate(requirements):
        for row in selected_curve_rows(conn, selection, requirement):
            key = (str(row[0]), idx)
            if key in seen:
                continue
            seen.add(key)
            resolved.append(_row_payload(row, zones, requirement, idx))
    return _contract(selection, requirements, resolved)


def config_requirements(config: dict[str, Any]) -> list[dict[str, Any]]:
    items = config.get("requirements")
    if isinstance(items, list):
        return [item for item in items if isinstance(item, dict) and item.get("value")]
    item = config.get("requirement")
    return [item] if isinstance(item, dict) and item.get("value") else []


def scope_wells(resolved: list[dict[str, Any]]) -> list[dict[str, Any]]:
    wells: dict[str, dict[str, Any]] = {}
    for row in resolved:
        wells[row["well_id"]] = {
            "well_id": row["well_id"],
            "well_name": row["well_name"],
        }
    return list(wells.values())


def _contract(
    selection: dict[str, Any],
    requirements: list[dict[str, Any]],
    resolved: list[dict[str, Any]],
) -> dict[str, Any]:
    contract = {
        "contract_version": "1.1",
        "node": "scope",
        "selection": selection,
        "requirements": requirements,
        "resolved": resolved,
    }
    if len(requirements) == 1:
        contract["requirement"] = requirements[0]
    return contract


def _row_payload(row, zones: dict[str, list], requirement: dict[str, Any], idx: int) -> dict[str, Any]:
    well_id = row[6]
    return {
        "curve_id": row[0],
        "curve_name": row[1],
        "measurement": row[2],
        "point_count": row[3],
        "depth_range_md": [row[4], row[5]],
        "well_id": well_id,
        "well_name": row[7],
        "dataset_id": row[8],
        "dataset_name": row[9],
        "dataset_type": row[10],
        "requirement": requirement,
        "requirement_index": idx,
        "zones": zones.get(well_id, []),
    }
