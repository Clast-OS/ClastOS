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


def test_workflow_run_honors_manual_gr_endpoints(workflow_client):
    spec = {
        "name": "VSH Manual",
        "nodes": [
            {"id": "scope", "type": "scope", "config": {"query": {"wells": {"name_in": ["A-1"]}, "curves": {"mnemonics": ["GR"]}}}},
            {"id": "vsh", "type": "vshale", "config": {"method": "linear", "gr_min_source": "manual", "gr_max_source": "manual", "gr_min_manual": 20, "gr_max_manual": 80}},
        ],
        "edges": [{"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "vsh", "targetPortId": "scope"}],
    }
    res = workflow_client.post("/workflow/run", json={"spec": spec})
    assert res.status_code == 200
    summary = res.json()["nodes"][1]["outputs"]["summary"]
    assert summary["gr_min_used"] == 20.0
    assert summary["gr_max_used"] == 80.0


def test_workflow_run_honors_row_endpoint_overrides(workflow_client):
    scope = workflow_client.post("/scope/resolve", json={"query": {"wells": {"name_in": ["A-1"]}, "curves": {"mnemonics": ["GR"]}}}).json()["wells"][0]
    spec = {
        "name": "VSH Row Override",
        "nodes": [
            {"id": "scope", "type": "scope", "config": {"query": {"wells": {"name_in": ["A-1"]}, "curves": {"mnemonics": ["GR"]}}}},
            {"id": "vsh", "type": "vshale", "config": {"method": "linear", "endpoint_overrides": {f'{scope["well_id"]}:full': {"gr_min_source": "manual", "gr_max_source": "manual", "gr_min_manual": 15, "gr_max_manual": 70}}}},
        ],
        "edges": [{"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "vsh", "targetPortId": "scope"}],
    }
    res = workflow_client.post("/workflow/run", json={"spec": spec})
    assert res.status_code == 200
    summary = res.json()["nodes"][1]["outputs"]["summary"]
    assert summary["gr_min_used"] == 15.0
    assert summary["gr_max_used"] == 70.0


def test_workflow_run_vshale_can_save_directly_to_parent_dataset(workflow_client):
    spec = {
        "name": "VSH Direct",
        "nodes": [
            {"id": "scope", "type": "scope", "config": {"query": {"wells": {"name_in": ["A-1"]}, "curves": {"mnemonics": ["GR"]}}}},
            {
                "id": "vsh",
                "type": "vshale",
                "config": {"method": "linear", "curveName": "VSH_D", "writeEnabled": True},
                "outputConfig": {"target": "parent", "datasetName": "", "suffix": "", "onConflict": "overwrite"},
            },
        ],
        "edges": [{"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "vsh", "targetPortId": "scope"}],
    }
    res = workflow_client.post("/workflow/run", json={"spec": spec})
    assert res.status_code == 200
    saved = workflow_client.get("/curves", params={"well_id": res.json()["nodes"][1]["outputs"]["result"]["well_id"]})
    assert any(curve["curve_name"] == "VSH_D" for curve in saved.json())


def test_workflow_run_vshale_defaults_saved_curve_name_to_vsh_gr(workflow_client):
    spec = {
        "name": "VSH Default",
        "nodes": [
            {"id": "scope", "type": "scope", "config": {"query": {"wells": {"name_in": ["A-1"]}, "curves": {"mnemonics": ["GR"]}}}},
            {
                "id": "vsh",
                "type": "vshale",
                "config": {"method": "linear", "writeEnabled": True},
                "outputConfig": {"target": "parent", "datasetName": "", "suffix": "", "onConflict": "overwrite"},
            },
        ],
        "edges": [{"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "vsh", "targetPortId": "scope"}],
    }
    res = workflow_client.post("/workflow/run", json={"spec": spec})
    assert res.status_code == 200
    saved = workflow_client.get("/curves", params={"well_id": res.json()["nodes"][1]["outputs"]["result"]["well_id"]})
    assert any(curve["curve_name"] == "Vsh_GR" for curve in saved.json())


def test_workflow_run_vshale_can_save_to_existing_dataset(workflow_client):
    spec = {
        "name": "VSH Existing",
        "nodes": [
            {"id": "scope", "type": "scope", "config": {"query": {"wells": {"name_in": ["A-1"]}, "curves": {"mnemonics": ["GR"]}}}},
            {
                "id": "vsh",
                "type": "vshale",
                "config": {"method": "linear", "curveName": "VSH_E", "writeEnabled": True},
                "outputConfig": {"target": "existing", "datasetName": "FINAL", "suffix": "", "onConflict": "overwrite"},
            },
        ],
        "edges": [{"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "vsh", "targetPortId": "scope"}],
    }
    res = workflow_client.post("/workflow/run", json={"spec": spec})
    assert res.status_code == 200
    saved = workflow_client.get("/curves", params={"well_id": res.json()["nodes"][1]["outputs"]["result"]["well_id"]})
    assert any(curve["curve_name"] == "VSH_E" for curve in saved.json())


def test_workflow_run_vshale_with_oracle_scope_saves_to_project_tree(workflow_client):
    spec = {
        "name": "VSH Oracle",
        "nodes": [
            {
                "id": "scope",
                "type": "scope",
                "config": {
                    "requirement": {"axis": "measurement", "value": "gamma_ray", "source": "vshale_hint"},
                    "selection": {
                        "well_ids": ["00000000-0000-0000-0000-000000000001"],
                        "dataset_name_filter": ["FINAL"],
                        "curve_name_filter": ["GAMMA"],
                        "interval": {"mode": "full_dataset", "zonation_dataset_id": None, "zone_ids": []},
                    },
                },
            },
            {
                "id": "vsh",
                "type": "vshale",
                "config": {"method": "linear", "curveName": "Vsh_GR", "writeEnabled": True},
                "outputConfig": {"target": "parent", "datasetName": "", "suffix": "", "onConflict": "overwrite"},
            },
        ],
        "edges": [{"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "vsh", "targetPortId": "scope"}],
    }
    first_well = workflow_client.get("/projects/wells").json()["wells"][0]
    spec["nodes"][0]["config"]["selection"]["well_ids"] = [first_well["well_id"]]
    res = workflow_client.post("/workflow/run", json={"spec": spec})
    assert res.status_code == 200
    assert res.json()["status"] == "done"
    wells = workflow_client.get("/projects/wells").json()["wells"]
    final_dataset = next(dataset for dataset in wells[0]["datasets"] if dataset["name"] == "FINAL")
    assert any(curve["name"] == "Vsh_GR" for curve in final_dataset["curves"])
