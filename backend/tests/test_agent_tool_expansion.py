import uuid

from agent.manifest import manifest
from tests.agent_tool_runtime import invoke_tool, tool_kind, tool_schemas
from tests.workflow_fixtures import workflow_client  # noqa: F401


def test_manifest_covers_live_domains():
    names = {item["name"] for item in manifest()}
    assert {"get_app_context", "list_wells", "read_curve_data", "list_canvases"} <= names
    assert {"edit_zones", "resolve_columns", "store_vault_file", "switch_view"} <= names
    assert {"list_user_node_capabilities", "search_user_node_capabilities"} <= names
    assert {"list_sops", "resolve_sop", "preview_sop_plan", "execute_sop_plan"} <= names


def test_manifest_classifies_live_tool_kinds():
    assert tool_kind("delete_well") == "destructive"
    assert tool_kind("delete_zone_dataset") == "destructive"
    assert tool_kind("switch_view") == "read"
    assert tool_kind("navigate_to_well") == "read"
    assert tool_kind("execute_sop_plan") == "operator"


def test_tool_schemas_have_required_function_fields():
    for schema in tool_schemas():
        fn = schema["function"]
        assert "name" in fn
        assert "description" in fn
        assert fn["parameters"]["type"] == "object"


def test_sop_execute_schema_accepts_target_wells():
    schema = next(row for row in tool_schemas() if row["function"]["name"] == "execute_sop_plan")
    props = schema["function"]["parameters"]["properties"]
    assert "well_names_or_ids" in props


def test_zone_canvas_and_ui_tools_work(workflow_client):
    well_id = invoke_tool("list_wells", {})["wells"][0]["well_id"]
    zone = invoke_tool("create_zone_dataset", {
        "well_id": well_id, "name": "TestZones", "kind": "zonation",
        "envelope_top_md": 1000.0, "envelope_base_md": 1002.0,
    })
    assert zone["status"] == "success"
    assert zone["slots"][0]["zone_name"] == "Zone 1"
    assert zone["id"] in [row["id"] for row in invoke_tool("list_zone_datasets", {"well_id": well_id})["zone_datasets"]]
    canvas_id = str(uuid.uuid4())
    canvas = invoke_tool("create_canvas", {"canvas_id": canvas_id, "name": "Agent Test Canvas", "canvas_json": {"nodes": [], "edges": []}})
    assert canvas["canvas_id"] == canvas_id
    action = invoke_tool("switch_view", {"view": "wellCanvas"})
    assert action == {"ui_action": True, "action": "switch_view", "params": {"view": "wellCanvas"}}


def test_metadata_and_catalog_tools_work(workflow_client):
    well = invoke_tool("list_wells", {})["wells"][0]
    renamed = invoke_tool("rename_well", {"well_id": well["well_id"], "new_name": "Renamed-Well"})
    assert renamed["status"] == "success"
    assert invoke_tool("resolve_columns", {"columns": ["GR", "RHOB"], "dataset_type": "log"})["mapping"] is not None
    assert isinstance(invoke_tool("browse_pwls", {})["items"], list)
