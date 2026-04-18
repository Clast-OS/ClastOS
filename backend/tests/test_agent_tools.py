from agent.tool_defs import manifest
from agent.tool_exec import execute_tool
from tests.workflow_fixtures import workflow_client


def test_agent_manifest_includes_workflow_tools():
    names = [item["name"] for item in manifest()]
    assert "get_workflow_manifest" in names
    assert "run_workflow" in names
    assert "get_workflow_run" in names


def test_agent_run_workflow_returns_read_only_run_record(workflow_client):
    spec = {
        "name": "Agent Preview",
        "nodes": [
            {"id": "scope", "type": "scope", "config": {"query": {"wells": {"name_in": ["A-1"]}, "curves": {"mnemonics": ["GR"]}}}},
            {"id": "vsh", "type": "vshale", "config": {"method": "linear", "writeEnabled": False}},
        ],
        "edges": [{"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "vsh", "targetPortId": "scope"}],
    }
    record = execute_tool("run_workflow", {"spec": spec})
    assert record["status"] == "done"
    assert record["workflow_name"] == "Agent Preview"


def test_agent_run_workflow_blocks_write_enabled_specs(workflow_client):
    spec = {
        "name": "Agent Write",
        "nodes": [
            {"id": "scope", "type": "scope", "config": {"query": {"wells": {"name_in": ["A-1"]}, "curves": {"mnemonics": ["GR"]}}}},
            {"id": "vsh", "type": "vshale", "config": {"method": "linear", "writeEnabled": True}},
        ],
        "edges": [{"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "vsh", "targetPortId": "scope"}],
    }
    try:
        execute_tool("run_workflow", {"spec": spec})
    except ValueError as exc:
        assert "require approvals" in str(exc)
    else:
        raise AssertionError("Expected write-enabled workflow spec to be blocked")
