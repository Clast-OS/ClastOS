"""Crossplot data endpoint tests: single well queries."""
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
