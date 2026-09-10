from database.connection import get_db
from tests.test_user_nodes_registry import _write_node
from tests.workflow_fixtures import workflow_client  # noqa: F401


def test_scoped_persist_honors_output_name(workflow_client, tmp_path, monkeypatch):
    root = tmp_path / "global_nodes"
    _write_node(root / "vsh", "vshale_user", name="Vshale", body=_curve_body())
    monkeypatch.setenv("CLASTOS_USER_NODE_LIBRARY", str(root))

    res = workflow_client.post("/user-nodes/vshale_user/run-scoped-and-persist", json={
        "scope": {"resolved": [_gamma_scope_row()]},
        "curveName": "VSH_FAST",
        "outputConfig": {"target": "parent", "suffix": "", "onConflict": "overwrite"},
    })

    assert res.status_code == 200
    assert res.json()["persisted_outputs"][0]["curve_name"] == "VSH_FAST"


def test_scoped_persist_can_skip_writes(workflow_client, tmp_path, monkeypatch):
    root = tmp_path / "global_nodes"
    _write_node(root / "vsh", "vshale_user", name="Vshale", body=_curve_body())
    monkeypatch.setenv("CLASTOS_USER_NODE_LIBRARY", str(root))

    res = workflow_client.post("/user-nodes/vshale_user/run-scoped-and-persist", json={
        "scope": {"resolved": [_gamma_scope_row()]},
        "writeEnabled": False,
    })

    assert res.status_code == 200
    assert res.json()["persisted_outputs"] == []


def _gamma_scope_row() -> dict:
    with get_db.locked_connection() as conn:
        row = conn.execute(
            "SELECT c.curve_id, c.well_id, w.well_name, c.dataset_id, d.dataset_name, "
            "d.dataset_type FROM curves c JOIN wells w ON c.well_id = w.well_id "
            "JOIN datasets d ON c.dataset_id = d.dataset_id WHERE c.curve_name = 'GAMMA' LIMIT 1"
        ).fetchone()
    return {"curve_id": row[0], "curve_name": "GAMMA", "measurement": "gamma_ray", "well_id": row[1], "well_name": row[2], "dataset_id": row[3], "dataset_name": row[4], "dataset_type": row[5]}


def _curve_body() -> str:
    return (
        "def run(context, inputs, params):\n"
        "    gr = inputs['gr']\n"
        "    return {'curves': [{'name': 'VSH', 'depth': gr['depth'],"
        " 'values': [v / 100.0 for v in gr['values']], 'unit': 'v/v',"
        " 'well_id': gr['well_id'], 'dataset_id': gr['dataset_id'],"
        " 'source_curve_id': gr['curve_id']}]}\n"
    )
