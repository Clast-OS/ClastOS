from tests.test_user_nodes_registry import _write_node
from tests.workflow_fixtures import workflow_client  # noqa: F401


def test_workflow_run_executes_user_node_from_scope(workflow_client, tmp_path, monkeypatch):
    root = tmp_path / "global_nodes"
    _write_node(root / "vsh", "vshale_user", name="Vshale User", body=_body())
    monkeypatch.setenv("CLASTOS_USER_NODE_LIBRARY", str(root))

    spec = {
        "name": "User Node",
        "nodes": [
            {"id": "scope", "type": "scope", "config": {"query": {"wells": {"name_in": ["A-1"]}, "curves": {"mnemonics": ["GR"]}}}},
            {"id": "user", "type": "user_node:vshale_user", "config": {"userNodeId": "vshale_user", "curveName": "VSH_RENAMED"}},
        ],
        "edges": [{"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "user", "targetPortId": "scope"}],
    }

    res = workflow_client.post("/workflow/run", json={"spec": spec})

    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "done"
    result = data["nodes"][1]["outputs"]["result"]
    assert result["persisted_outputs"][0]["curve_name"] == "VSH_RENAMED"
    saved = workflow_client.get("/curves", params={"well_id": result["persisted_outputs"][0]["well_id"]})
    assert any(curve["curve_name"] == "VSH_RENAMED" for curve in saved.json())


def test_workflow_run_passes_selected_user_node_method(workflow_client, tmp_path, monkeypatch):
    root = tmp_path / "global_nodes"
    _write_method_node(root / "selector", "selector")
    monkeypatch.setenv("CLASTOS_USER_NODE_LIBRARY", str(root))
    spec = {
        "name": "User Method",
        "nodes": [
            {"id": "scope", "type": "scope", "config": {"query": {"wells": {"name_in": ["A-1"]}, "curves": {"mnemonics": ["GR"]}}}},
            {"id": "user", "type": "user_node:selector", "config": {"userNodeId": "selector", "method": "sp_norm"}},
        ],
        "edges": [{"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "user", "targetPortId": "scope"}],
    }

    res = workflow_client.post("/workflow/run", json={"spec": spec})

    assert res.status_code == 200
    summary = res.json()["nodes"][1]["outputs"]["summary"]
    assert summary["method"] == "sp_norm"


def _body() -> str:
    return (
        "def run(context, inputs, params):\n"
        "    gr = inputs['gr']\n"
        "    values = [value / 100.0 for value in gr['values']]\n"
        "    return {'curves': [{'name': 'VSH_USER', 'depth': gr['depth'],"
        " 'values': values, 'unit': 'v/v', 'well_id': gr['well_id'],"
        " 'dataset_id': gr['dataset_id'], 'source_curve_id': gr['curve_id']}],"
        " 'summary': {'samples': len(values)}}\n"
    )


def _write_method_node(root, node_id: str) -> None:
    root.mkdir(parents=True, exist_ok=True)
    (root / "logic.py").write_text(
        "def run(context, inputs, params):\n"
        "    return {'summary': {'method': params.get('method')}}\n",
        encoding="utf-8",
    )
    (root / "doc.md").write_text("# Selector\n", encoding="utf-8")
    (root / f"{node_id}.node.json").write_text(
        '{"id":"selector","name":"Selector","version":"1.0.0",'
        '"python_path":"logic.py","wiki_page_path":"doc.md","active":true,'
        '"inputs":[{"id":"gr","label":"GR","type":"Curve"}],'
        '"outputs":[{"id":"summary","label":"Summary","type":"Summary"}],'
        '"methods":[{"id":"linear","label":"Linear"},{"id":"sp_norm","label":"SP Norm"}]}',
        encoding="utf-8",
    )
