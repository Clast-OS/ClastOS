"""Histogram endpoint tests."""
import json
import uuid
from typing import Any

from database.connection import get_db


def _seed_zone_interval(data: dict[str, Any]) -> str:
    conn = get_db.get_connection()
    row = conn.execute(
        "SELECT id FROM zone_datasets WHERE well_id = ? AND name = 'Zonation'",
        [data["well_id"]],
    ).fetchone()
    if row:
        return row[0]
    dataset_id = str(uuid.uuid4())
    conn.execute(
        "INSERT INTO zone_datasets (id, well_id, name, kind, envelope_top_md, envelope_base_md, created_at, updated_at) VALUES (?, ?, 'Zonation', 'zonation', 100.0, 102.0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)",
        [dataset_id, data["well_id"]],
    )
    conn.execute(
        "INSERT INTO zone_slots (id, dataset_id, ord, zone_name, top_md, base_md, created_at, updated_at) VALUES (?, ?, 1, 'Reservoir', 100.5, 101.0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)",
        [str(uuid.uuid4()), dataset_id],
    )
    return dataset_id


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


def test_single_well_histogram_returns_expected_counts(
    crossplot_client,
    seeded_crossplot_project: dict[str, Any],
) -> None:
    data = seeded_crossplot_project
    response = crossplot_client.get(
        "/histogram/data",
        params={"well_ids": data["well_id"], "curve": "NEU", "bins": 3},
    )
    payload = response.json()
    assert response.status_code == 200
    assert payload["stats"]["visible_points"] == 4
    assert payload["stats"]["total_points"] == 4
    assert sum(bin_row["total_count"] for bin_row in payload["bins"]) == 4
    assert payload["groups"][0]["curve"]["curve_name"] == "NEU"


def test_multi_well_histogram_groups_by_well(
    crossplot_client,
    seeded_crossplot_project: dict[str, Any],
) -> None:
    data = seeded_crossplot_project
    response = crossplot_client.get(
        "/histogram/data",
        params={"well_ids": f"{data['well_id']},{data['well2_id']}", "curve": "NEU", "bins": 4},
    )
    payload = response.json()
    assert response.status_code == 200
    group_ids = {group["group_id"] for group in payload["groups"]}
    assert data["well_id"] in group_ids
    assert data["well2_id"] in group_ids
    assert any(data["well_id"] in bin_row["groups"] for bin_row in payload["bins"])


def test_histogram_respects_dataset_scope(
    crossplot_client,
    seeded_crossplot_project: dict[str, Any],
) -> None:
    data = seeded_crossplot_project
    response = crossplot_client.get(
        "/histogram/data",
        params={
            "well_ids": f"{data['well_id']},{data['well2_id']}",
            "dataset_ids": data["dataset_id"],
            "curve": "NEU",
            "bins": 3,
        },
    )
    payload = response.json()
    assert response.status_code == 200
    assert payload["stats"]["visible_points"] == 4
    assert [group["well_id"] for group in payload["groups"]] == [data["well_id"]]


def test_histogram_respects_zone_interval(
    crossplot_client,
    seeded_crossplot_project: dict[str, Any],
) -> None:
    data = seeded_crossplot_project
    _seed_zone_interval(data)
    response = crossplot_client.get(
        "/histogram/data",
        params={
            "well_ids": data["well_id"],
            "curve": "NEU",
            "bins": 2,
            "zone_dataset_name": "Zonation",
            "zone_names": "Reservoir",
        },
    )
    payload = response.json()
    assert response.status_code == 200
    assert payload["stats"]["visible_points"] == 2
    assert payload["depth_range"] == {"min": 100.5, "max": 101.0}


def test_histogram_filters_match_crossplot_behavior(
    crossplot_client,
    seeded_crossplot_project: dict[str, Any],
) -> None:
    data = seeded_crossplot_project
    filters = [{
        "filterId": "gr-under-30",
        "type": "curve_expression",
        "label": "GR < 30",
        "enabled": True,
        "logic": "AND",
        "inverted": False,
        "color": None,
        "expressionCurveId": data["curve_ids"]["GR"],
        "expressionCurveName": "GR",
        "conditions": [{"operator": "<", "value": 30, "logic": "AND"}],
    }]
    response = crossplot_client.get(
        "/histogram/data",
        params={
            "well_ids": data["well_id"],
            "curve": "NEU",
            "bins": 2,
            "filters": json.dumps(filters),
        },
    )
    payload = response.json()
    assert response.status_code == 200
    assert payload["stats"]["visible_points"] == 1
    assert payload["stats"]["filtered_points"] == 3


def test_histogram_curve_expression_filter_resolves_per_well(
    crossplot_client,
    seeded_crossplot_project: dict[str, Any],
) -> None:
    data = seeded_crossplot_project
    filters = [{
        "filterId": "gr-under-30-multiwell",
        "type": "curve_expression",
        "label": "GR < 30",
        "enabled": True,
        "logic": "AND",
        "inverted": False,
        "color": None,
        "expressionCurveId": data["curve_ids"]["GR"],
        "expressionCurveName": "GR",
        "conditions": [{"operator": "<", "value": 30, "logic": "AND"}],
    }]
    response = crossplot_client.get(
        "/histogram/data",
        params={
            "well_ids": f"{data['well_id']},{data['well2_id']}",
            "curve": "NEU",
            "bins": 3,
            "filters": json.dumps(filters),
        },
    )
    payload = response.json()
    assert response.status_code == 200
    assert payload["stats"]["visible_points"] == 3
    assert payload["stats"]["filtered_points"] == 6
    sample_counts = {group["well_id"]: group["sample_count"] for group in payload["groups"]}
    assert sample_counts == {data["well_id"]: 1, data["well2_id"]: 2}


def test_histogram_curve_expression_filter_matches_shared_measurement(
    crossplot_client,
    seeded_crossplot_project: dict[str, Any],
) -> None:
    data = seeded_crossplot_project
    _retag_gamma_measurements(data)
    filters = [{
        "filterId": "gamma-under-30-multiwell",
        "type": "curve_expression",
        "label": "GR < 30",
        "enabled": True,
        "logic": "AND",
        "inverted": False,
        "color": None,
        "expressionCurveId": data["curve_ids"]["GR"],
        "expressionCurveName": "GR",
        "expressionMeasurement": "gamma_ray",
        "conditions": [{"operator": "<", "value": 30, "logic": "AND"}],
    }]
    response = crossplot_client.get(
        "/histogram/data",
        params={
            "well_ids": f"{data['well_id']},{data['well2_id']}",
            "curve": "NEU",
            "bins": 3,
            "filters": json.dumps(filters),
        },
    )
    payload = response.json()
    assert response.status_code == 200
    assert payload["stats"]["visible_points"] == 3
    sample_counts = {group["well_id"]: group["sample_count"] for group in payload["groups"]}
    assert sample_counts == {data["well_id"]: 1, data["well2_id"]: 2}


def test_histogram_returns_ambiguous_candidates_instead_of_error(
    crossplot_client,
    seeded_crossplot_project: dict[str, Any],
) -> None:
    data = seeded_crossplot_project
    response = crossplot_client.get(
        "/histogram/data",
        params={"well_ids": data["well_id"], "curve": "DEN"},
    )
    payload = response.json()
    assert response.status_code == 200
    assert payload["ambiguous_matches"]


def test_histogram_returns_full_domain_for_pan_window(
    crossplot_client,
    seeded_crossplot_project: dict[str, Any],
) -> None:
    data = seeded_crossplot_project
    response = crossplot_client.get(
        "/histogram/data",
        params={
            "well_ids": data["well_id"],
            "curve": "NEU",
            "bins": 3,
            "x_min": 0.2,
            "x_max": 0.3,
        },
    )
    payload = response.json()
    assert response.status_code == 200
    assert payload["x_range"] == {"min": 0.2, "max": 0.3}
    assert payload["domain_x_range"] == {"min": 0.2, "max": 0.35}
