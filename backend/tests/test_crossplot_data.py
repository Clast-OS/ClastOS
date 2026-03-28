"""Crossplot data endpoint tests: queries, resolution, mineral lines."""
from typing import Any

from fastapi.testclient import TestClient

from main import app


def test_single_well_returns_all_points_no_limit(seeded_crossplot_project: dict[str, Any]) -> None:
    client = TestClient(app)
    data = seeded_crossplot_project
    response = client.get(
        "/crossplot/data",
        params={"well_ids": data["well_id"], "x_curve": "NEU", "y_curve": "DEN"},
    )
    assert response.status_code == 200
    assert response.json()["total_points"] == 4


def test_multi_well_points_tagged_with_well_id(seeded_crossplot_project: dict[str, Any]) -> None:
    client = TestClient(app)
    data = seeded_crossplot_project
    response = client.get(
        "/crossplot/data",
        params={"well_ids": f"{data['well_id']},{data['well2_id']}", "x_curve": "NEU", "y_curve": "DEN"},
    )
    well_ids = {p["well_id"] for p in response.json()["points"]}
    assert data["well_id"] in well_ids
    assert data["well2_id"] in well_ids


def test_curve_resolved_by_exact_name(seeded_crossplot_project: dict[str, Any]) -> None:
    client = TestClient(app)
    data = seeded_crossplot_project
    response = client.get(
        "/crossplot/data",
        params={"well_ids": data["well_id"], "x_curve": "NEU", "y_curve": "DEN"},
    )
    assert response.json()["wells"][0]["x_curve"]["resolved_via"] == "exact_match"


def test_curve_resolved_by_alias(seeded_crossplot_project: dict[str, Any]) -> None:
    client = TestClient(app)
    data = seeded_crossplot_project
    response = client.get(
        "/crossplot/data",
        params={"well_ids": data["well_id"], "x_curve": "RHOB", "y_curve": "NEU"},
    )
    assert response.json()["wells"][0]["x_curve"]["resolved_via"] == "alias"


def test_curve_resolved_by_pwls_property_name(seeded_crossplot_project: dict[str, Any]) -> None:
    client = TestClient(app)
    data = seeded_crossplot_project
    response = client.get(
        "/crossplot/data",
        params={"well_ids": data["well_id"], "x_curve": "bulk density", "y_curve": "NEU"},
    )
    assert response.json()["wells"][0]["x_curve"]["resolved_via"] == "pwls_property"


def test_ambiguous_returns_candidates_not_error(seeded_crossplot_project: dict[str, Any]) -> None:
    client = TestClient(app)
    data = seeded_crossplot_project
    response = client.get(
        "/crossplot/data",
        params={"well_ids": data["well_id"], "x_curve": "DEN", "y_curve": "NEU"},
    )
    assert response.json()["ambiguous_matches"]


def test_null_quality_points_excluded(seeded_crossplot_project: dict[str, Any]) -> None:
    client = TestClient(app)
    data = seeded_crossplot_project
    response = client.get(
        "/crossplot/data",
        params={"well_ids": data["well_id"], "x_curve": "NEU", "y_curve": "DEN"},
    )
    assert response.json()["total_points"] == 4


def test_color_curve_joined_at_matching_depths(seeded_crossplot_project: dict[str, Any]) -> None:
    client = TestClient(app)
    data = seeded_crossplot_project
    response = client.get(
        "/crossplot/data",
        params={"well_ids": data["well_id"], "x_curve": "NEU", "y_curve": "DEN", "color_curve": "GR"},
    )
    null_c = [p for p in response.json()["points"] if p["depth"] == 101.0][0]
    assert null_c["c"] is None


def test_mineral_lines_for_density_neutron_only(seeded_crossplot_project: dict[str, Any]) -> None:
    client = TestClient(app)
    curve_ids = seeded_crossplot_project["curve_ids"]
    response = client.get("/crossplot/mineral-lines", params={"x_curve": curve_ids["NEU"], "y_curve": curve_ids["DEN"]})
    assert len(response.json()["lines"]) == 3

    response = client.get("/crossplot/mineral-lines", params={"x_curve": curve_ids["GR"], "y_curve": curve_ids["DEN"]})
    assert response.json()["lines"] == []


def test_resolve_curve_empty_term(seeded_crossplot_project: dict[str, Any]) -> None:
    client = TestClient(app)
    data = seeded_crossplot_project
    response = client.post("/crossplot/resolve-curve", json={"well_ids": [data["well_id"]], "term": ""})
    payload = response.json()
    assert response.status_code == 200
    assert len(payload["matches"]) > 0
    assert payload["matches"][0]["well_name"] == "Suggested Types"
    assert payload["matches"][0]["well_id"] == "all"
