import json

from agent.tool_defs import manifest, TOOL_KINDS
from agent.tool_exec import execute_tool
from tests.workflow_fixtures import workflow_client


def test_agent_manifest_includes_workflow_tools():
    names = [item["name"] for item in manifest()]
    assert "get_workflow_manifest" in names
    assert "preview_workflow" in names
    assert "commit_workflow" in names
    assert "get_workflow_run" in names


def test_agent_manifest_classifies_kinds_correctly():
    assert TOOL_KINDS["preview_workflow"] == "read"
    assert TOOL_KINDS["commit_workflow"] == "write"
    assert TOOL_KINDS["rename_well"] == "write"
    assert TOOL_KINDS["list_wells"] == "read"


def test_agent_preview_workflow_returns_run_record(workflow_client):
    spec = {
        "name": "Agent Preview",
        "nodes": [
            {"id": "scope", "type": "scope", "config": {"query": {"wells": {"name_in": ["A-1"]}, "curves": {"mnemonics": ["GR"]}}}},
            {"id": "vsh", "type": "vshale", "config": {"method": "linear"}},
        ],
        "edges": [{"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "vsh", "targetPortId": "scope"}],
    }
    record = execute_tool("preview_workflow", {"spec": spec})
    assert record["status"] == "done"
    assert record["workflow_name"] == "Agent Preview"


def test_agent_preview_workflow_strips_write_enabled_nodes(workflow_client):
    """preview_workflow silently strips writeEnabled so a preview always runs."""
    spec = {
        "name": "Agent Strip Write",
        "nodes": [
            {"id": "scope", "type": "scope", "config": {"query": {"wells": {"name_in": ["A-1"]}, "curves": {"mnemonics": ["GR"]}}}},
            {"id": "vsh", "type": "vshale", "config": {"method": "linear", "writeEnabled": True}},
        ],
        "edges": [{"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "vsh", "targetPortId": "scope"}],
    }
    record = execute_tool("preview_workflow", {"spec": spec})
    assert record["status"] == "done"


def test_agent_preview_workflow_accepts_stringified_spec(workflow_client):
    spec = {
        "name": "Agent Preview String",
        "nodes": [
            {"id": "scope", "type": "scope", "config": {"query": {"wells": {"name_in": ["A-1"]}, "curves": {"mnemonics": ["GR"]}}}},
            {"id": "vsh", "type": "vshale", "config": {"method": "linear"}},
        ],
        "edges": [{"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "vsh", "targetPortId": "scope"}],
    }
    record = execute_tool("preview_workflow", {"spec": json.dumps(spec)})
    assert record["status"] == "done"


def test_agent_commit_workflow_runs_write_enabled_spec(workflow_client):
    """commit_workflow is the write path — approval is enforced at the graph level, not here."""
    spec = {
        "name": "Agent Commit",
        "nodes": [
            {"id": "scope", "type": "scope", "config": {"query": {"wells": {"name_in": ["A-1"]}, "curves": {"mnemonics": ["GR"]}}}},
            {"id": "vsh", "type": "vshale", "config": {"method": "linear"}},
        ],
        "edges": [{"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "vsh", "targetPortId": "scope"}],
    }
    record = execute_tool("commit_workflow", {"spec": spec})
    assert record["status"] == "done"
