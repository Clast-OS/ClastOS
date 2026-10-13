from database.connection import get_db
from tests.test_user_nodes_registry import _write_node
from tests.workflow_fixtures import workflow_client  # noqa: F401
def test_user_node_scoped_run_binds_curve_payload(workflow_client, tmp_path, monkeypatch):
    root = tmp_path / "global_nodes"
    _write_node(root / "vsh", "vshale_user", name="Vshale", body=(
        "def run(context, inputs, params):\n"
        "    gr = inputs['gr']\n"
        "    return {'summary': {'samples': len(gr['values']),"
        " 'curve': gr['curve_name'], 'gr_min': params['gr_min']}}\n"
    ))
    monkeypatch.setenv("CLASTOS_USER_NODE_LIBRARY", str(root))

    res = workflow_client.post("/user-nodes/vshale_user/run-scoped", json={
        "scope": {"resolved": [_gamma_scope_row()]},
        "params": {"gr_min": 12},
    })

    assert res.status_code == 200
    assert res.json()["outputs"]["summary"] == {
        "samples": 5,
        "curve": "GAMMA",
        "gr_min": 12,
    }
def test_user_node_scoped_run_honors_row_endpoint_overrides(workflow_client, tmp_path, monkeypatch):
    root = tmp_path / "global_nodes"
    _write_node(root / "vsh", "vshale_user", name="Vshale", body="def run(context, inputs, params):\n    return {'summary': {'gr_min': params['gr_min'], 'method': params.get('method')}}\n")
    monkeypatch.setenv("CLASTOS_USER_NODE_LIBRARY", str(root))
    row = _gamma_scope_row()
    key = f'{row["well_id"]}:full'
    res = workflow_client.post("/user-nodes/vshale_user/run-scoped", json={"scope": {"resolved": [row]}, "params": {"gr_min": 12, "method": "clavier", "endpoint_overrides": {key: {"gr_min_source": "manual", "gr_min_manual": 40.0, "method": "linear"}}}})
    assert res.status_code == 200
    assert res.json()["outputs"]["summary"] == {"gr_min": 40.0, "method": "linear"}
def test_user_node_scoped_run_uses_row_stats_for_endpoint_sources(workflow_client, tmp_path, monkeypatch):
    root = tmp_path / "global_nodes"
    _write_node(root / "vsh", "vshale_user", name="Vshale", body="def run(context, inputs, params):\n    return {'summary': {'gr_min': params['gr_min']}}\n")
    monkeypatch.setenv("CLASTOS_USER_NODE_LIBRARY", str(root))
    row = _gamma_scope_row(); row["zones"] = [{"zone_id": "z1", "zone_name": "Middle", "top_md": 1000.5, "base_md": 1001.5}]
    res = workflow_client.post("/user-nodes/vshale_user/run-scoped", json={"scope": {"resolved": [row]}, "params": {"gr_min_source": "max_value"}})
    assert res.status_code == 200
    assert res.json()["outputs"]["summary"] == {"gr_min": 75.0}
def test_user_node_scoped_run_can_persist_outputs(workflow_client, tmp_path, monkeypatch):
    root = tmp_path / "global_nodes"
    _write_node(root / "vsh", "vshale_user", name="Vshale", body=(
        "def run(context, inputs, params):\n"
        "    gr = inputs['gr']\n"
        "    return {'curves': [{'name': 'VSH_SCOPE', 'depth': gr['depth'],"
        " 'values': [v / 100.0 for v in gr['values']], 'unit': 'v/v',"
        " 'well_id': gr['well_id'], 'dataset_id': gr['dataset_id'],"
        " 'source_curve_id': gr['curve_id']}], 'summary': {}}\n"
    ))
    monkeypatch.setenv("CLASTOS_USER_NODE_LIBRARY", str(root))

    res = workflow_client.post("/user-nodes/vshale_user/run-scoped-and-persist", json={
        "scope": {"resolved": [_gamma_scope_row()]},
        "outputConfig": {"target": "parent", "suffix": "", "onConflict": "overwrite"},
    })

    assert res.status_code == 200
    saved = res.json()["persisted_outputs"][0]
    assert saved["curve_name"] == "VSH_SCOPE"
    curves = workflow_client.get("/curves", params={"well_id": saved["well_id"]}).json()
    assert any(curve["curve_name"] == "VSH_SCOPE" for curve in curves)
def _gamma_scope_row() -> dict:
    with get_db.locked_connection() as conn:
        row = conn.execute(
            "SELECT c.curve_id, c.well_id, w.well_name, c.dataset_id, d.dataset_name, "
            "d.dataset_type FROM curves c JOIN wells w ON c.well_id = w.well_id "
            "JOIN datasets d ON c.dataset_id = d.dataset_id WHERE c.curve_name = 'GAMMA' LIMIT 1"
        ).fetchone()
    return {"curve_id": row[0], "curve_name": "GAMMA", "measurement": "gamma_ray", "well_id": row[1], "well_name": row[2], "dataset_id": row[3], "dataset_name": row[4], "dataset_type": row[5]}


def _zoned_gamma_row() -> dict:
    row = _gamma_scope_row()
    row["zones"] = [
        {"zone_id": "z1", "zone_name": "Upper", "top_md": 1000.0, "base_md": 1001.0},
        {"zone_id": "z2", "zone_name": "Lower", "top_md": 1001.0, "base_md": 1002.0},
    ]
    return row


def test_user_node_scoped_run_rejects_divergent_zone_overrides(workflow_client, tmp_path, monkeypatch):
    """A single script run cannot honor per-zone overrides that resolve a
    param differently per zone: fail loud instead of silently dropping one."""
    root = tmp_path / "global_nodes"
    _write_node(root / "vsh", "vshale_user", name="Vshale", body="def run(context, inputs, params):\n    return {'summary': {'gr_min': params['gr_min']}}\n")
    monkeypatch.setenv("CLASTOS_USER_NODE_LIBRARY", str(root))
    row = _zoned_gamma_row()
    res = workflow_client.post("/user-nodes/vshale_user/run-scoped", json={
        "scope": {"resolved": [row]},
        "params": {"gr_min": 12, "endpoint_overrides": {
            f'{row["well_id"]}:z1': {"gr_min_source": "manual", "gr_min_manual": 40.0},
            f'{row["well_id"]}:z2': {"gr_min_source": "manual", "gr_min_manual": 80.0},
        }},
    })
    assert res.status_code == 400, res.json()
    assert "single zone" in res.json()["detail"]


def test_user_node_scoped_run_allows_matching_zone_overrides(workflow_client, tmp_path, monkeypatch):
    """Zone overrides that resolve exactly what the well-level run uses are
    harmless: the run proceeds with no error."""
    root = tmp_path / "global_nodes"
    _write_node(root / "vsh", "vshale_user", name="Vshale", body="def run(context, inputs, params):\n    return {'summary': {'gr_min': params['gr_min']}}\n")
    monkeypatch.setenv("CLASTOS_USER_NODE_LIBRARY", str(root))
    row = _zoned_gamma_row()
    res = workflow_client.post("/user-nodes/vshale_user/run-scoped", json={
        "scope": {"resolved": [row]},
        "params": {"gr_min": 12, "endpoint_overrides": {
            f'{row["well_id"]}:z1': {"gr_min_source": "manual", "gr_min_manual": 12.0},
        }},
    })
    assert res.status_code == 200, res.json()
    assert res.json()["outputs"]["summary"] == {"gr_min": 12.0}
