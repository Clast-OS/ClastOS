from tests.workflow_fixtures import workflow_client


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
