from __future__ import annotations

from services.scope_oracle import build_universe

REQUIREMENT = {"axis": "measurement", "value": "gamma_ray"}


def requested_wells(conn, project_id: str, tokens: list[str]) -> tuple[dict[str, str], list[tuple[str, str]]]:
    rows = conn.execute(
        "SELECT well_id, well_name FROM wells WHERE project_id = ? "
        "AND is_active = TRUE ORDER BY well_name",
        [project_id],
    ).fetchall()
    if not tokens or _all_wells(tokens):
        return {row[0]: row[1] for row in rows}, []
    by_id = {row[0]: (row[0], row[1]) for row in rows}
    by_name: dict[str, list[tuple[str, str]]] = {}
    for row in rows:
        by_name.setdefault(row[1], []).append((row[0], row[1]))
    resolved: dict[str, str] = {}
    failures: list[tuple[str, str]] = []
    for token in tokens:
        current = str(token).strip()
        if current in by_id:
            well_id, well_name = by_id[current]
            resolved[well_id] = well_name
            continue
        matches = by_name.get(current, [])
        if len(matches) == 1:
            well_id, well_name = matches[0]
            resolved[well_id] = well_name
            continue
        if len(matches) > 1:
            failures.append((current, "Ambiguous well name; use the well UUID instead."))
            continue
        failures.append((current, "Well not found in the active project."))
    return resolved, failures


def _all_wells(tokens: list[str]) -> bool:
    return any(str(token).strip().lower() == "all" for token in tokens)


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
