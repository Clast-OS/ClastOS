from __future__ import annotations

from services.sops.curves import curve_rows
from services.sops.requirements import node_requirements


def build_scopes(conn, capability: dict, well_ids: list[str], zones: dict[str, list]) -> tuple[list[dict], list[str], list[str]]:
    req_rows, blockers = [], []
    for req in node_requirements(capability):
        rows = curve_rows(conn, req, well_ids)
        if not rows:
            blockers.append(f"No curve found for {req['axis']}={req['value']}.")
        req_rows.append((req, rows))
    if blockers:
        return [], blockers, []
    scopes, warnings = [], []
    for well_id in well_ids:
        selected = [_first_for_well(rows, well_id) for _, rows in req_rows]
        if any(row is None for row in selected):
            missing = [f"{req['axis']}={req['value']}" for (req, _), row in zip(req_rows, selected) if row is None]
            name = next((r["well_name"] for _, rows in req_rows for r in rows if r["well_id"] == well_id), well_id)
            warnings.append(f"skipped well {name!r}: missing {', '.join(missing)}")
            continue
        scopes.extend(_zone_scopes(well_id, selected, zones.get(well_id, [])))
    if not scopes:
        blockers.append(f"No complete scope for {capability['name']}.")
    return scopes, blockers, warnings


def _first_for_well(rows: list[dict], well_id: str) -> dict | None:
    return next((row for row in rows if row["well_id"] == well_id), None)


def _zone_scopes(well_id: str, rows: list[dict], zones: list[dict]) -> list[dict]:
    if not zones:
        return [{"scope_key": f"{well_id}:full", "resolved": [_with_zones(row, []) for row in rows]}]
    return [
        {
            "scope_key": f"{well_id}:{zone['zone_id']}",
            "zone": zone,
            "resolved": [_with_zones(row, [zone]) for row in rows],
        }
        for zone in zones
    ]


def _with_zones(row: dict, zones: list[dict]) -> dict:
    return {**row, "zones": zones}
