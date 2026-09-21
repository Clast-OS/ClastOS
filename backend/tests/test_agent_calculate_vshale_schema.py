from agent.manifest import manifest
from agent.system_prompt import SYSTEM_PROMPT


def test_manifest_routes_computation_through_sop_native_nodes():
    names = {item["name"] for item in manifest()}
    assert "calculate_vshale" not in names
    assert {"list_sops", "resolve_sop", "preview_sop_plan", "execute_sop_plan"} <= names
    assert {"list_user_node_capabilities", "search_user_node_capabilities"} <= names


def test_system_prompt_forbids_direct_calculation():
    assert "calculate_vshale" not in SYSTEM_PROMPT
    assert "Never compute petrophysical properties directly" in SYSTEM_PROMPT
    assert "user-node requests" in SYSTEM_PROMPT
    assert "WorkflowSpec" not in SYSTEM_PROMPT
    assert "Gathering Information" not in SYSTEM_PROMPT
