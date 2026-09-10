import json
import uuid

from database.connection import get_db
from tests.agent_tool_runtime import invoke_tool
from tests.test_agent_add_curve_to_canvas import _seed_sp_canvas
from tests.workflow_fixtures import workflow_client  # noqa: F401


def test_agent_adds_curve_next_to_rightmost_track_without_reference(workflow_client):
    canvas_id, well_id = _seed_sp_canvas()
    _append_rhob_track(canvas_id, well_id)
    result = invoke_tool("add_curve_to_canvas", {"curve_name": "GR", "canvas_id": canvas_id, "well_id": well_id})
    tracks = result["canvas_json"]["panels"][0]["tracks"]
    assert [track["curves"][0]["curveName"] for track in tracks] == ["SP", "RHOB", "GAMMA"]


def _append_rhob_track(canvas_id: str, well_id: str) -> None:
    conn = get_db.get_connection()
    user_id = conn.execute("SELECT user_id FROM users WHERE username='tester'").fetchone()[0]
    dataset_id = conn.execute("SELECT dataset_id FROM datasets WHERE well_id=? LIMIT 1", [well_id]).fetchone()[0]
    curve_id = str(uuid.uuid4())
    conn.execute(
        "INSERT INTO curves (curve_id,dataset_id,well_id,curve_name,curve_name_original,curve_type,unit_original,unit,depth_from,depth_to,point_count,loaded_by,measurement) VALUES (?,?,?,?,?,'raw','g/cc','g/cc',1000,1002,5,?,?)",
        [curve_id, dataset_id, well_id, "RHOB", "RHOB", user_id, "bulk_density"],
    )
    row = conn.execute("SELECT canvas_json FROM canvas_documents WHERE canvas_id=?", [canvas_id]).fetchone()
    canvas = json.loads(row[0])
    canvas["panels"][0]["tracks"].append({
        "trackId": "rhob-track",
        "trackType": "curve",
        "width": 180,
        "curves": [_rhob_curve(curve_id, well_id)],
    })
    conn.execute("UPDATE canvas_documents SET canvas_json=? WHERE canvas_id=?", [json.dumps(canvas), canvas_id])


def _rhob_curve(curve_id: str, well_id: str) -> dict:
    return {
        "instanceId": "rhob-instance", "curveId": curve_id, "curveName": "RHOB",
        "wellId": well_id, "wellName": "A-1", "color": "#6B7280", "lineWidth": 2,
        "opacity": 1, "scaleMin": 1.95, "scaleMax": 2.95, "scaleType": "linear",
        "scaleReversed": True, "visible": True, "unit": "g/cc",
    }
