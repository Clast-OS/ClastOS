import json
from fastapi.testclient import TestClient
from main import app
from tests.test_crossplot import seeded_crossplot_project
import pytest

def test_debug(seeded_crossplot_project):
    client = TestClient(app)
    data = seeded_crossplot_project
    filters = [{
        "filterId": "f7",
        "type": "curve_expression",
        "expressionCurveId": data["curve_ids"]["GR"],
        "conditions": [{"operator": "<", "value": 50, "logic": "AND"}],
        "logic": "AND",
        "enabled": True,
        "inverted": False,
    }]
    response = client.post(
        "/crossplot/trendline/classical",
        json={
            "well_ids": [data["well_id"]],
            "x_curve_id": data["curve_ids"]["NEU"],
            "y_curve_id": data["curve_ids"]["DEN"],
            "trendline_type": "linear",
            "filters": filters,
            "apply_to": "filtered",
        },
    )
    print("STATUS", response.status_code)
    print("PAYLOAD", response.json())

