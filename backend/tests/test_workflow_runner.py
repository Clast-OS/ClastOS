from tests.workflow_fixtures import workflow_client


def test_scope_resolve_filters_gamma_ray(workflow_client):
    body = {"query": {"wells": {"field_in": ["ORITO"]}, "datasets": {"name_in": ["FINAL"]}, "curves": {"measurement_in": ["gamma_ray"]}}}
    res = workflow_client.post("/scope/resolve", json=body)
    assert res.status_code == 200
    assert len(res.json()["wells"]) == 2


def test_workflow_run_vshale_and_save_curve(workflow_client):
    spec = {
        "name": "VSH",
        "nodes": [
            {"id": "scope", "type": "scope", "config": {"query": {"wells": {"name_in": ["A-1"]}, "curves": {"mnemonics": ["GR"]}}}},
            {"id": "vsh", "type": "vshale", "config": {"method": "linear", "zone_clipping": "endpoints_only"}},
            {"id": "out", "type": "curve_output", "config": {"curveName": "VSH", "writeEnabled": True}},
        ],
        "edges": [
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "vsh", "targetPortId": "scope"},
            {"sourceNodeId": "vsh", "sourcePortId": "result", "targetNodeId": "out", "targetPortId": "curve"},
        ],
    }
    res = workflow_client.post("/workflow/run", json={"spec": spec})
    assert res.status_code == 200
    assert res.json()["status"] == "done"
    saved = workflow_client.get("/curves", params={"well_id": res.json()["nodes"][1]["outputs"]["result"]["well_id"]})
    assert any(curve["curve_name"] == "VSH" for curve in saved.json())


def test_workflow_run_rejects_multi_well_scope(workflow_client):
    spec = {
        "name": "Multi",
        "nodes": [
            {"id": "scope", "type": "scope", "config": {"query": {"datasets": {"name_in": ["FINAL"]}, "curves": {"mnemonics": ["GR"]}}}},
            {"id": "vsh", "type": "vshale", "config": {}},
        ],
        "edges": [{"sourceNodeId": "scope", "sourcePortId": "wells", "targetNodeId": "vsh", "targetPortId": "scope"}],
    }
    res = workflow_client.post("/workflow/run", json={"spec": spec})
    assert res.status_code == 200
    assert res.json()["status"] == "error"
    assert res.json()["nodes"][1]["error"]["code"] == "multi_well_unsupported"
