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


def test_agent_scope_oracle_defaults_to_gamma_ray_when_args_missing(workflow_client):
    result = execute_tool("scope_oracle", {})
    assert result["requirement"] == {"axis": "measurement", "value": "gamma_ray"}
    assert result["requirement_inferred"] is True
    assert "stats" in result


def test_agent_scope_oracle_reports_missing_partial_requirement(workflow_client):
    result = execute_tool("scope_oracle", {"axis": "measurement"})
    assert result["status"] == "error"
    assert "requires both 'axis' and 'value'" in result["message"]


def test_agent_scope_oracle_builds_scope_node_config_from_alias_backed_gr(workflow_client):
    result = execute_tool("scope_oracle", {"axis": "measurement", "value": "gamma_ray"})
    assert result["stats"]["matching_wells"] == 2
    assert result["scope_node_config"] is not None
    assert result["scope_node_config"]["selection"]["curve_name_filter"] == ["GAMMA"]
    assert len(result["scope_node_config"]["selection"]["well_ids"]) == 2
