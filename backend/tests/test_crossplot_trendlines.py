"""Crossplot trendline tests: classical, ML, custom equation."""
import json
from typing import Any

from fastapi.testclient import TestClient

from database.connection import get_db
from main import app


def test_linear_trendline_returns_r2_and_equation(seeded_crossplot_project: dict[str, Any]) -> None:
    client = TestClient(app)
    data = seeded_crossplot_project
    response = client.post("/crossplot/trendline/classical", json={"well_ids": [data["well_id"]], "x_curve": data["curve_ids"]["NEU"], "y_curve": data["curve_ids"]["DEN"], "trendline_type": "linear"})
    payload = response.json()
    assert payload["equation_str"]
    assert payload["r2"] is not None


def test_polynomial_degree2(seeded_crossplot_project: dict[str, Any]) -> None:
    client = TestClient(app)
    data = seeded_crossplot_project
    response = client.post("/crossplot/trendline/classical", json={"well_ids": [data["well_id"]], "x_curve": data["curve_ids"]["NEU"], "y_curve": data["curve_ids"]["DEN"], "trendline_type": "polynomial", "degree": 2})
    assert response.json()["degree"] == 2


def test_power_law_fit(seeded_crossplot_project: dict[str, Any]) -> None:
    client = TestClient(app)
    data = seeded_crossplot_project
    response = client.post("/crossplot/trendline/classical", json={"well_ids": [data["well_id"]], "x_curve": data["curve_ids"]["NEU"], "y_curve": data["curve_ids"]["DEN"], "trendline_type": "power_law"})
    assert len(response.json()["coefficients"]) == 2


def test_pickett_only_for_rt_phi_axes(seeded_crossplot_project: dict[str, Any]) -> None:
    client = TestClient(app)
    data = seeded_crossplot_project
    response = client.post("/crossplot/trendline/classical", json={"well_ids": [data["well_id"]], "x_curve": data["curve_ids"]["NEU"], "y_curve": data["curve_ids"]["RDEP"], "trendline_type": "pickett"})
    assert response.status_code == 200
    response = client.post("/crossplot/trendline/classical", json={"well_ids": [data["well_id"]], "x_curve": data["curve_ids"]["GR"], "y_curve": data["curve_ids"]["DEN"], "trendline_type": "pickett"})
    assert response.status_code == 400


def test_ml_trendline_random_forest_with_cv(seeded_crossplot_project: dict[str, Any]) -> None:
    client = TestClient(app)
    data = seeded_crossplot_project
    response = client.post("/crossplot/trendline/ml", json={"well_ids": [data["well_id"]], "x_curve": data["curve_ids"]["NEU"], "y_curve": data["curve_ids"]["DEN"], "filters": [], "apply_to": "all", "algorithm": "random_forest", "hyperparameters": {"n_estimators": 10, "max_depth": 3}, "cross_validate": True, "cv_folds": 3, "save_as_workflow_node": False})
    assert len(response.json()["cv_scores"]) == 3


def test_ml_trendline_saves_workflow_instance(seeded_crossplot_project: dict[str, Any]) -> None:
    client = TestClient(app)
    data = seeded_crossplot_project
    response = client.post("/crossplot/trendline/ml", json={"well_ids": [data["well_id"]], "x_curve": data["curve_ids"]["NEU"], "y_curve": data["curve_ids"]["DEN"], "filters": [], "apply_to": "all", "algorithm": "random_forest", "hyperparameters": {"n_estimators": 5, "max_depth": 2}, "cross_validate": False, "cv_folds": 2, "save_as_workflow_node": True})
    workflow_instance_id = response.json()["workflow_instance_id"]
    assert workflow_instance_id is not None
    conn = get_db.get_connection()
    row = conn.execute("SELECT workflow_id FROM workflow_instances WHERE workflow_id = ?", [workflow_instance_id]).fetchone()
    assert row is not None


def test_gaussian_process_returns_confidence_interval(seeded_crossplot_project: dict[str, Any]) -> None:
    client = TestClient(app)
    data = seeded_crossplot_project
    response = client.post("/crossplot/trendline/ml", json={"well_ids": [data["well_id"]], "x_curve": data["curve_ids"]["NEU"], "y_curve": data["curve_ids"]["DEN"], "filters": [], "apply_to": "all", "algorithm": "gaussian_process", "hyperparameters": {}, "cross_validate": False, "cv_folds": 2, "save_as_workflow_node": False})
    payload = response.json()
    assert payload["ci_upper"] is not None
    assert payload["ci_lower"] is not None


def test_custom_equation_safe_eval(seeded_crossplot_project: dict[str, Any]) -> None:
    client = TestClient(app)
    data = seeded_crossplot_project
    response = client.post("/crossplot/trendline/classical", json={"well_ids": [data["well_id"]], "x_curve": data["curve_ids"]["NEU"], "y_curve": data["curve_ids"]["DEN"], "trendline_type": "custom", "equation": "2.0 * x + 1.0"})
    assert len(response.json()["curve_points"]) == 200


def test_trendline_applied_to_filtered_points_only(seeded_crossplot_project: dict[str, Any]) -> None:
    client = TestClient(app)
    data = seeded_crossplot_project
    filters = [{"filterId": "f7", "type": "curve_expression", "expressionCurveId": data["curve_ids"]["GR"], "conditions": [{"operator": "<", "value": 50, "logic": "AND"}], "logic": "AND", "enabled": True, "inverted": False}]
    response = client.post("/crossplot/trendline/classical", json={"well_ids": [data["well_id"]], "x_curve": data["curve_ids"]["NEU"], "y_curve": data["curve_ids"]["DEN"], "trendline_type": "linear", "filters": filters, "apply_to": "filtered"})
    assert response.json()["n_points"] < 4
