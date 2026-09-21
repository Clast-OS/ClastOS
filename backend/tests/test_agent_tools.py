from agent.manifest import manifest
from tests.agent_tool_runtime import invoke_tool, tool_kind
from tests.workflow_fixtures import workflow_client  # noqa: F401


def test_agent_manifest_excludes_workflow_tools():
    names = {item["name"] for item in manifest()}
    assert "scope_oracle" not in names
    assert "preview_workflow" not in names
    assert "commit_workflow" not in names
    assert "get_workflow_manifest" not in names


def test_agent_manifest_classifies_live_kinds():
    assert tool_kind("execute_sop_plan") == "operator"
    assert tool_kind("rename_well") == "write"
    assert tool_kind("list_wells") == "read"
    assert tool_kind("delete_curve") == "destructive"


def test_agent_manifest_has_no_direct_calculation_tool():
    names = {item["name"] for item in manifest()}
    assert "calculate_vshale" not in names


def test_agent_get_project_inventory_returns_counts(workflow_client):
    result = invoke_tool("get_project_inventory", {})
    assert result["wells"] >= 2
    assert result["datasets"] >= 2
    assert result["curves"] >= 2


def test_agent_list_wells_returns_seeded_names(workflow_client):
    wells = invoke_tool("list_wells", {})["wells"]
    assert len(wells) >= 2
    assert "A-1" in [well["well_name"] for well in wells]
