from __future__ import annotations

from services.scope_oracle import build_universe

REQUIREMENT = {"axis": "measurement", "value": "gamma_ray"}


def requested_wells(conn, project_id: str, well_ids: list[str]) -> dict[str, str]:
    if not well_ids:
        rows = conn.execute(
            "SELECT well_id, well_name FROM wells WHERE project_id = ? "
            "AND is_active = TRUE ORDER BY well_name",
            [project_id],
        ).fetchall()
        return {row[0]: row[1] for row in rows}
    placeholders = ",".join("?" * len(well_ids))
    rows = conn.execute(
        f"SELECT well_id, well_name FROM wells WHERE project_id = ? "
        f"AND is_active = TRUE AND well_id IN ({placeholders})",
        [project_id, *well_ids],
    ).fetchall()
    names = {row[0]: row[1] for row in rows}
    return {well_id: names.get(well_id, well_id) for well_id in well_ids}


def available_targets(conn, project_id: str) -> dict[str, dict]:
    universe = build_universe(conn, project_id, REQUIREMENT)
    well_names = {well["well_id"]: well["well_name"] for well in universe.get("wells", [])}
    choices: list[dict] = []
    for group in universe.get("curve_groups", []):
        if not group.get("satisfies_requirement"):
            continue
        for item in group.get("instances", []):
            choices.append(
                {
                    "well_id": item["well_id"],
                    "well_name": well_names.get(item["well_id"], item["well_id"]),
                    "curve_name": group["curve_name"],
                    "source_dataset_name": item["dataset_name"],
                }
            )
    choices.sort(key=lambda item: (item["well_name"], item["source_dataset_name"], item["curve_name"]))
    targets: dict[str, dict] = {}
    for item in choices:
        targets.setdefault(item["well_id"], item)
    return targets
