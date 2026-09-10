import uuid

import pytest
from pydantic_ai.exceptions import ModelRetry

from database.connection import get_db
from tests.agent_tool_runtime import invoke_tool
from tests.test_agent_add_curve_to_canvas import _seed_sp_canvas
from tests.workflow_fixtures import workflow_client  # noqa: F401


def test_agent_adds_curve_when_well_name_is_passed(workflow_client):
    canvas_id, _well_id = _seed_sp_canvas()
    result = invoke_tool(
        "add_curve_to_canvas",
        {"curve_name": "GR", "canvas_id": canvas_id, "well_id": "A-1", "reference_curve": "SP"},
    )
    curve = result["canvas_json"]["panels"][0]["tracks"][1]["curves"][0]
    assert result["status"] == "added"
    assert curve["curveName"] == "GAMMA"
    assert result["params"]["well_id"] == curve["wellId"]


def test_agent_adds_curve_from_named_dataset(workflow_client):
    canvas_id, well_id = _seed_sp_canvas()
    _seed_raw_las_gr(well_id)
    result = invoke_tool(
        "add_curve_to_canvas",
        {"measurement": "gamma_ray", "dataset_name": "Raw LAS", "canvas_id": canvas_id, "well_id": "A-1"},
    )
    curve = result["canvas_json"]["panels"][0]["tracks"][1]["curves"][0]
    assert result["status"] == "added"
    assert curve["curveName"] == "GR"


def test_agent_asks_for_dataset_when_curve_match_is_ambiguous(workflow_client):
    canvas_id, well_id = _seed_sp_canvas()
    _seed_raw_las_gr(well_id)
    with pytest.raises(ModelRetry) as exc:
        invoke_tool(
            "add_curve_to_canvas",
            {"measurement": "gamma_ray", "canvas_id": canvas_id, "well_id": "A-1"},
        )
    assert "which dataset to use" in str(exc.value)
    assert "Raw LAS" in str(exc.value)
    assert "FINAL" in str(exc.value)


def _seed_raw_las_gr(well_id: str) -> None:
    conn = get_db.get_connection()
    user_id = conn.execute("SELECT user_id FROM users WHERE username='tester'").fetchone()[0]
    dataset_id, curve_id = str(uuid.uuid4()), str(uuid.uuid4())
    conn.execute(
        "INSERT INTO datasets (dataset_id,well_id,dataset_name,dataset_type,depth_from,depth_to,depth_type,loaded_by) VALUES (?,?,'Raw LAS','las',1000,1002,'MD',?)",
        [dataset_id, well_id, user_id],
    )
    conn.execute(
        "INSERT INTO curves (curve_id,dataset_id,well_id,curve_name,curve_name_original,curve_type,unit_original,unit,depth_from,depth_to,point_count,loaded_by,measurement) VALUES (?,?,?,?,?,'raw','GAPI','GAPI',1000,1002,5,?,?)",
        [curve_id, dataset_id, well_id, "GR", "GR", user_id, "gamma_ray"],
    )
