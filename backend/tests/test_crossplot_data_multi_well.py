"""Crossplot data endpoint tests: multi-well, resolution, nulls, mineral lines."""
import uuid
from typing import Any

from database.connection import get_db


def _retag_gamma_measurements(data: dict[str, Any]) -> None:
    conn = get_db.get_connection()
    _update_curve_with_data_detached(
        conn,
        data["curve_ids"]["GR"],
        "UPDATE curves SET measurement = 'gamma_ray', measurement_source = 'user' WHERE curve_id = ?",
    )
    _update_curve_with_data_detached(
        conn,
        data["curve_ids"]["GR2"],
        "UPDATE curves SET curve_name = 'ALT_GAMMA', curve_name_original = 'ALT_GAMMA', measurement = 'gamma_ray', measurement_source = 'user' WHERE curve_id = ?",
    )


def _update_curve_with_data_detached(conn, curve_id: str, sql: str) -> None:
    rows = conn.execute(
        "SELECT curve_id, depth, depth_original, value, value_original, unit_original, quality_flag FROM curve_data WHERE curve_id = ? ORDER BY depth",
        [curve_id],
    ).fetchall()
    conn.execute("DELETE FROM curve_data WHERE curve_id = ?", [curve_id])
    conn.execute(sql, [curve_id])
    if rows:
        conn.executemany(
            "INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) VALUES (?, ?, ?, ?, ?, ?, ?)",
            rows,
        )


def test_multi_well_points_tagged_with_well_id(crossplot_client, seeded_crossplot_project: dict[str, Any]) -> None:
    data = seeded_crossplot_project
    response = crossplot_client.get(
        "/crossplot/data",
        params={"well_ids": f"{data['well_id']},{data['well2_id']}", "x_curve": "NEU", "y_curve": "DEN"},
    )
    well_ids = {p["well_id"] for p in response.json()["points"]}
    assert data["well_id"] in well_ids
    assert data["well2_id"] in well_ids


def test_ambiguous_returns_candidates_not_error(crossplot_client, seeded_crossplot_project: dict[str, Any]) -> None:
    data = seeded_crossplot_project
    response = crossplot_client.get(
        "/crossplot/data",
        params={"well_ids": data["well_id"], "x_curve": "DEN", "y_curve": "NEU"},
    )
    assert response.json()["ambiguous_matches"]


def test_null_quality_points_excluded(crossplot_client, seeded_crossplot_project: dict[str, Any]) -> None:
    data = seeded_crossplot_project
    response = crossplot_client.get(
        "/crossplot/data",
        params={"well_ids": data["well_id"], "x_curve": "NEU", "y_curve": "DEN"},
    )
    assert response.json()["total_points"] == 4


def test_nearest_depth_matching_keeps_shifted_samples(crossplot_client, seeded_crossplot_project: dict[str, Any]) -> None:
    data = seeded_crossplot_project
    shifted_curve_id = str(uuid.uuid4())
    conn = get_db.get_connection()
    conn.execute(
        "INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_name_original, curve_type, unit_original, unit, depth_from, depth_to, point_count, min_value, max_value, mean_value, loaded_by) VALUES (?, ?, ?, 'SHIFT_DEN', 'SHIFT_DEN', 'raw', 'G/CC', 'G/CC', 100.0, 102.0, 5, 2.3, 2.4, 2.35, ?)",
        [shifted_curve_id, data["dataset_id"], data["well_id"], data["user_id"]],
    )
    conn.executemany(
        "INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) VALUES (?, ?, ?, ?, ?, 'G/CC', 0)",
        [(shifted_curve_id, depth + 0.005, depth + 0.005, value, value) for depth, value in [(100.0, 2.3), (100.5, 2.32), (101.0, 2.35), (101.5, 2.37), (102.0, 2.4)]],
    )

    response = crossplot_client.get(
        "/crossplot/data",
        params={"well_ids": data["well_id"], "x_curve": data["curve_ids"]["NEU"], "y_curve": shifted_curve_id},
    )

    payload = response.json()
    assert payload["total_points"] == 4
    assert [point["depth"] for point in payload["points"]] == [100.0, 100.5, 101.0, 101.5]


def test_color_curve_joined_at_matching_depths(crossplot_client, seeded_crossplot_project: dict[str, Any]) -> None:
    data = seeded_crossplot_project
    response = crossplot_client.get(
        "/crossplot/data",
        params={"well_ids": data["well_id"], "x_curve": "NEU", "y_curve": "DEN", "color_curve": "GR"},
    )
    null_c = [p for p in response.json()["points"] if p["depth"] == 101.0][0]
    assert null_c["c"] is None


def test_mineral_lines_for_density_neutron_only(crossplot_client, seeded_crossplot_project: dict[str, Any]) -> None:
    curve_ids = seeded_crossplot_project["curve_ids"]
    response = crossplot_client.get("/crossplot/mineral-lines", params={"x_curve": curve_ids["NEU"], "y_curve": curve_ids["DEN"]})
    assert len(response.json()["lines"]) == 3

    response = crossplot_client.get("/crossplot/mineral-lines", params={"x_curve": curve_ids["GR"], "y_curve": curve_ids["DEN"]})
    assert response.json()["lines"] == []


def test_resolve_curve_empty_term(crossplot_client, seeded_crossplot_project: dict[str, Any]) -> None:
    data = seeded_crossplot_project
    response = crossplot_client.post("/crossplot/resolve-curve", json={"well_ids": [data["well_id"]], "term": ""})
    payload = response.json()
    assert response.status_code == 200
    assert len(payload["matches"]) > 0
    assert payload["matches"][0]["well_name"] == "Suggested Types"
    assert payload["matches"][0]["well_id"] == "all"


def test_resolve_curve_groups_shared_measurement_suggestions(
    crossplot_client,
    seeded_crossplot_project: dict[str, Any],
) -> None:
    data = seeded_crossplot_project
    _retag_gamma_measurements(data)
    response = crossplot_client.post(
        "/crossplot/resolve-curve",
        json={"well_ids": [data["well_id"], data["well2_id"]], "term": ""},
    )
    payload = response.json()
    gamma_match = next(match for match in payload["matches"] if match["quantity_type"] == "gamma_ray")
    assert gamma_match["well_id"] == "all"
    assert gamma_match["curve_name"] == "GR"


def test_resolve_curve_matches_different_curve_names_by_measurement(
    crossplot_client,
    seeded_crossplot_project: dict[str, Any],
) -> None:
    data = seeded_crossplot_project
    _retag_gamma_measurements(data)
    response = crossplot_client.post(
        "/crossplot/resolve-curve",
        json={"well_ids": [data["well_id"], data["well2_id"]], "term": "gamma_ray"},
    )
    payload = response.json()
    matches_by_well = {match["well_id"]: match["curve_name"] for match in payload["matches"]}
    assert matches_by_well[data["well_id"]] == "GR"
    assert matches_by_well[data["well2_id"]] == "ALT_GAMMA"
