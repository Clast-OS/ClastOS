"""Multi-well trendline tests: classical regression filtering."""
import pytest
from fastapi.testclient import TestClient
from main import app
from fixtures_multi_well import setup_multi_well_data

client = TestClient(app)


def test_trendline_strict_multi_well_filtering(setup_multi_well_data):
    data = setup_multi_well_data
    payload = {
        "well_ids": [data["well1_id"], data["well2_id"]],
        "x_curve": "GR", "y_curve": "NPHI",
        "trendline_type": "linear", "apply_to": "selection",
        "depths": [f"{data['well1_id']}|100.0", f"{data['well1_id']}|101.0"]
    }
    response = client.post("/crossplot/trendline/classical", json=payload)
    assert response.status_code == 200
    res_data = response.json()
    # Points: (10, 100) and (20, 200) => y = 0.000 + 10.000x
    assert "0.000" in res_data["equation_str"]
    assert "10.000" in res_data["equation_str"]
    assert "1000" not in res_data["equation_str"]
    assert "2000" not in res_data["equation_str"]
