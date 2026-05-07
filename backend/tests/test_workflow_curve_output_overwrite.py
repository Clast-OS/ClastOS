from tests.workflow_fixtures import workflow_client
from database.connection import get_db


def test_workflow_overwrite_reports_replaced_curve_id(workflow_client):
    spec = {
        "name": "VSH Overwrite",
        "nodes": [
            {"id": "scope", "type": "scope", "config": {"query": {"wells": {"name_in": ["A-1"]}, "curves": {"mnemonics": ["GR"]}}}},
            {"id": "vsh", "type": "vshale", "config": {"method": "linear", "curveName": "VSH_R", "writeEnabled": True}, "outputConfig": {"target": "parent", "datasetName": "", "suffix": "", "onConflict": "overwrite"}},
        ],
        "edges": [{"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "vsh", "targetPortId": "scope"}],
    }
    first = workflow_client.post("/workflow/run", json={"spec": spec}).json()["nodes"][1]["outputs"]["result"]["curve_id"]
    second = workflow_client.post("/workflow/run", json={"spec": spec}).json()["nodes"][1]["outputs"]["result"]
    assert second["replaced_curve_id"] == first


def test_workflow_overwrite_retires_same_well_duplicate_names(workflow_client):
    spec = _spec("VSH_R")
    first = workflow_client.post("/workflow/run", json={"spec": spec}).json()["nodes"][1]["outputs"]["result"]
    _insert_duplicate(first)
    second = workflow_client.post("/workflow/run", json={"spec": spec}).json()["nodes"][1]["outputs"]["result"]
    rows = get_db.get_connection().execute(
        "SELECT curve_id FROM curves WHERE well_id = ? AND UPPER(curve_name) = 'VSH_R' AND is_active = TRUE",
        [first["well_id"]],
    ).fetchall()
    assert rows == [(second["curve_id"],)]
    assert set(second["replaced_curve_ids"]) == {first["curve_id"], "duplicate-vsh"}


def _spec(name: str) -> dict:
    return {
        "name": "VSH Overwrite",
        "nodes": [
            {"id": "scope", "type": "scope", "config": {"query": {"wells": {"name_in": ["A-1"]}, "curves": {"mnemonics": ["GR"]}}}},
            {"id": "vsh", "type": "vshale", "config": {"method": "linear", "curveName": name, "writeEnabled": True}, "outputConfig": {"target": "parent", "datasetName": "", "suffix": "", "onConflict": "overwrite"}},
        ],
        "edges": [{"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "vsh", "targetPortId": "scope"}],
    }


def _insert_duplicate(curve: dict) -> None:
    conn = get_db.get_connection()
    user_id = conn.execute("SELECT user_id FROM users LIMIT 1").fetchone()[0]
    conn.execute("INSERT INTO datasets (dataset_id, well_id, dataset_name, dataset_type, depth_from, depth_to, depth_type, loaded_by) VALUES ('duplicate-ds', ?, 'Workflow Outputs', 'workflow', 1000, 1002, 'MD', ?)", [curve["well_id"], user_id])
    conn.execute("INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_name_original, curve_type, unit_original, unit, depth_from, depth_to, point_count, loaded_by) VALUES ('duplicate-vsh', 'duplicate-ds', ?, 'VSH_R', 'VSH_R', 'workflow', 'v/v', 'v/v', 1000, 1002, 1, ?)", [curve["well_id"], user_id])
