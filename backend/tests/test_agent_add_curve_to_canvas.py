import json
import uuid

from database.connection import get_db
from tests.agent_tool_runtime import invoke_tool, manifest_rows, tool_kind
from tests.workflow_fixtures import workflow_client  # noqa: F401


def _seed_sp_canvas():
    conn = get_db.get_connection()
    user_id = conn.execute("SELECT user_id FROM users WHERE username='tester'").fetchone()[0]
    well_id, dataset_id = conn.execute("SELECT well_id,dataset_id FROM datasets LIMIT 1").fetchone()
    sp_id, canvas_id = str(uuid.uuid4()), str(uuid.uuid4())
    conn.execute(
        "INSERT INTO curves (curve_id,dataset_id,well_id,curve_name,curve_name_original,curve_type,unit_original,unit,depth_from,depth_to,point_count,loaded_by,measurement) VALUES (?,?,?,?,?,'raw','mV','mV',1000,1002,5,?,?)",
        [sp_id, dataset_id, well_id, "SP", "SP", user_id, "spontaneous_potential"],
    )
    canvas = {
        "canvasId": canvas_id,
        "name": "Canvas",
        "panels": [{"panelId": "p1", "depthTrack": {"width": 80}, "tracks": [_sp_track(sp_id, well_id)]}],
        "masterViewport": {"depthFrom": 1000, "depthTo": 1002},
    }
    project_id = conn.execute("SELECT project_id FROM projects LIMIT 1").fetchone()[0]
    conn.execute(
        "INSERT INTO canvas_documents (canvas_id,project_id,name,canvas_json,is_active) VALUES (?,?,?,?,TRUE)",
        [canvas_id, project_id, "Canvas", json.dumps(canvas)],
    )
    return canvas_id, well_id


def _sp_track(sp_id: str, well_id: str) -> dict:
    curve = {
        "instanceId": "sp-instance",
        "curveId": sp_id,
        "curveName": "SP",
        "wellId": well_id,
        "wellName": "A-1",
        "color": "#6B7280",
        "lineWidth": 2,
        "opacity": 1,
        "scaleMin": -100,
        "scaleMax": 100,
        "scaleType": "linear",
        "scaleReversed": False,
        "visible": True,
        "unit": "mV",
    }
    return {"trackId": "sp-track", "trackType": "curve", "width": 180, "curves": [curve]}


def test_agent_adds_curve_by_mnemonic_next_to_reference(workflow_client):
    canvas_id, well_id = _seed_sp_canvas()
    result = invoke_tool("add_curve_to_canvas", {"curve_name": "GR", "canvas_id": canvas_id, "well_id": well_id, "reference_curve": "SP"})
    tracks = result["canvas_json"]["panels"][0]["tracks"]
    assert result["status"] == "added"
    assert result["action"] == "reload_canvases"
    assert [track["curves"][0]["curveName"] for track in tracks] == ["SP", "GAMMA"]
    assert tracks[1]["curves"][0]["displayName"] == "Gamma Ray"


def test_agent_adds_curve_by_measurement(workflow_client):
    canvas_id, well_id = _seed_sp_canvas()
    result = invoke_tool("add_curve_to_canvas", {"measurement": "gamma_ray", "canvas_id": canvas_id, "well_id": well_id, "reference_measurement": "spontaneous_potential"})
    curve = result["canvas_json"]["panels"][0]["tracks"][1]["curves"][0]
    assert curve["curveName"] == "GAMMA"
    assert result["params"]["well_id"] == well_id


def test_add_curve_to_canvas_tool_is_registered_as_write():
    assert {"name": "add_curve_to_canvas", "kind": "write"} in manifest_rows()
    assert tool_kind("add_curve_to_canvas") == "write"
