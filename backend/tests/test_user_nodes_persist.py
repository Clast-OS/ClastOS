from database.connection import get_db
from tests.test_user_nodes_registry import _write_node
from tests.workflow_fixtures import workflow_client  # noqa: F401


def test_user_node_run_and_persist_saves_curve(workflow_client, tmp_path, monkeypatch):
    well_id, dataset_id, source_curve_id = _source_curve()
    root = tmp_path / "global_nodes"
    _write_node(root / "vsh", "vshale_user", name="Vshale", body=_curve_body())
    monkeypatch.setenv("CLASTOS_USER_NODE_LIBRARY", str(root))

    res = workflow_client.post("/user-nodes/vshale_user/run-and-persist", json={
        "inputs": {"gr": {"well_id": well_id, "dataset_id": dataset_id, "curve_id": source_curve_id}},
        "outputConfig": {"target": "parent", "suffix": "_USER", "onConflict": "version"},
    })

    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "done"
    saved = data["persisted_outputs"][0]
    assert saved["curve_name"] == "VSH_USER"
    assert saved["source_curve_id"] == source_curve_id
    assert saved["unit"] == "v/v"
    rows = get_db.get_connection().execute(
        "SELECT curve_name FROM curves WHERE curve_id = ?", [saved["curve_id"]]
    ).fetchall()
    assert rows == [("VSH_USER",)]


def test_user_node_persist_requires_depth(workflow_client, tmp_path, monkeypatch):
    root = tmp_path / "global_nodes"
    _write_node(root / "bad", "bad_curve", name="Bad", body=(
        "def run(context, inputs, params):\n"
        "    return {'curves': [{'name': 'VSH', 'values': [0.1], 'unit': 'v/v',"
        " 'well_id': 'w', 'dataset_id': 'd'}]}\n"
    ))
    monkeypatch.setenv("CLASTOS_USER_NODE_LIBRARY", str(root))

    res = workflow_client.post("/user-nodes/bad_curve/run-and-persist", json={})

    assert res.status_code == 200
    assert res.json()["status"] == "invalid_output"
    assert "missing `depth`" in res.json()["validation_errors"][0]


def test_user_node_persist_reports_replaced_curve_id(workflow_client, tmp_path, monkeypatch):
    well_id, dataset_id, source_curve_id = _source_curve()
    root = tmp_path / "global_nodes"
    _write_node(root / "vsh", "vshale_user", name="Vshale", body=_curve_body())
    monkeypatch.setenv("CLASTOS_USER_NODE_LIBRARY", str(root))
    first = workflow_client.post("/user-nodes/vshale_user/run-and-persist", json={
        "inputs": {"gr": {"well_id": well_id, "dataset_id": dataset_id, "curve_id": source_curve_id}},
        "outputConfig": {"target": "parent", "suffix": "_USER", "onConflict": "overwrite"},
    }).json()["persisted_outputs"][0]["curve_id"]
    second = workflow_client.post("/user-nodes/vshale_user/run-and-persist", json={
        "inputs": {"gr": {"well_id": well_id, "dataset_id": dataset_id, "curve_id": source_curve_id}},
        "outputConfig": {"target": "parent", "suffix": "_USER", "onConflict": "overwrite"},
    }).json()["persisted_outputs"][0]
    assert second["replaced_curve_id"] == first


def _source_curve():
    return get_db.get_connection().execute(
        "SELECT well_id, dataset_id, curve_id FROM curves WHERE curve_name = 'GAMMA' LIMIT 1"
    ).fetchone()


def _curve_body() -> str:
    return (
        "def run(context, inputs, params):\n"
        "    gr = inputs['gr']\n"
        "    return {'curves': [{'name': 'VSH', 'depth': [1000.0, 1000.5],"
        " 'values': [0.1, 0.2], 'unit': 'v/v', 'well_id': gr['well_id'],"
        " 'dataset_id': gr['dataset_id'], 'source_curve_id': gr['curve_id']}]}\n"
    )
