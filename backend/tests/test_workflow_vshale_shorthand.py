from tests.workflow_fixtures import workflow_client


def test_workflow_run_honors_shorthand_gr_bounds(workflow_client):
    spec = {
        "name": "VSH Shorthand",
        "nodes": [
            {
                "id": "scope",
                "type": "scope",
                "config": {"query": {"wells": {"name_in": ["A-1"]}, "curves": {"mnemonics": ["GR"]}}},
            },
            {
                "id": "vsh",
                "type": "vshale",
                "config": {"method": "linear", "gr_min": 20, "gr_max": 80},
            },
        ],
        "edges": [{"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "vsh", "targetPortId": "scope"}],
    }
    response = workflow_client.post("/workflow/run", json={"spec": spec})
    summary = response.json()["nodes"][1]["outputs"]["summary"]
    assert response.status_code == 200
    assert summary["gr_min_used"] == 20.0
    assert summary["gr_max_used"] == 80.0
