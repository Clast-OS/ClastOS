"""Crossplot trendline tests: classical regression types."""
from typing import Any

def test_linear_trendline_returns_r2_and_equation(crossplot_client, seeded_crossplot_project: dict[str, Any]) -> None:
    data = seeded_crossplot_project
    response = crossplot_client.post("/crossplot/trendline/classical", json={"well_ids": [data["well_id"]], "x_curve": data["curve_ids"]["NEU"], "y_curve": data["curve_ids"]["DEN"], "trendline_type": "linear"})
    payload = response.json()
    assert payload["equation_str"]
    assert payload["r2"] is not None


def test_polynomial_degree2(crossplot_client, seeded_crossplot_project: dict[str, Any]) -> None:
    data = seeded_crossplot_project
    response = crossplot_client.post("/crossplot/trendline/classical", json={"well_ids": [data["well_id"]], "x_curve": data["curve_ids"]["NEU"], "y_curve": data["curve_ids"]["DEN"], "trendline_type": "polynomial", "degree": 2})
    assert response.json()["degree"] == 2


def test_power_law_fit(crossplot_client, seeded_crossplot_project: dict[str, Any]) -> None:
    data = seeded_crossplot_project
    response = crossplot_client.post("/crossplot/trendline/classical", json={"well_ids": [data["well_id"]], "x_curve": data["curve_ids"]["NEU"], "y_curve": data["curve_ids"]["DEN"], "trendline_type": "power_law"})
    assert len(response.json()["coefficients"]) == 2


def test_pickett_only_for_rt_phi_axes(crossplot_client, seeded_crossplot_project: dict[str, Any]) -> None:
    data = seeded_crossplot_project
    response = crossplot_client.post("/crossplot/trendline/classical", json={"well_ids": [data["well_id"]], "x_curve": data["curve_ids"]["NEU"], "y_curve": data["curve_ids"]["RDEP"], "trendline_type": "pickett"})
    assert response.status_code == 200
    response = crossplot_client.post("/crossplot/trendline/classical", json={"well_ids": [data["well_id"]], "x_curve": data["curve_ids"]["GR"], "y_curve": data["curve_ids"]["DEN"], "trendline_type": "pickett"})
    assert response.status_code == 400
