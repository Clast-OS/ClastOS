"""Integration tests for the expanded tool surface (tool_exec.py).

Each test exercises execute_tool() directly against a real in-memory DB
seeded by the workflow_fixtures.workflow_client fixture so we have wells,
datasets, curves, and a project open.
"""
from __future__ import annotations

import uuid

import pytest

from agent.tool_defs import TOOL_KINDS, manifest, tool_schemas
from agent.tool_exec import execute_tool
from tests.workflow_fixtures import workflow_client  # noqa: F401


# ── Manifest coverage ─────────────────────────────────────────────────────────

def test_manifest_covers_all_kinds():
    names = {t["name"] for t in manifest()}
    assert "get_app_context" in names
    assert "get_current_user" in names
    assert "close_project" in names
    assert "delete_well" in names
    assert "delete_dataset" in names
    assert "delete_curve" in names
    assert "read_curve_data" in names
    assert "get_well_depth_range" in names
    assert "get_pwls_status" in names
    assert "store_vault_file" in names
    assert "analyze_las" in names
    assert "get_project_inventory" in names
    assert "resolve_columns" in names
    assert "list_canvases" in names
    assert "edit_zones" in names
    assert "switch_view" in names


def test_destructive_kind_assigned_to_deletes():
    assert TOOL_KINDS["delete_well"] == "destructive"
    assert TOOL_KINDS["delete_dataset"] == "destructive"
    assert TOOL_KINDS["delete_curve"] == "destructive"
    assert TOOL_KINDS["delete_zone_dataset"] == "destructive"
    assert TOOL_KINDS["delete_canvas"] == "destructive"


def test_ui_action_tools_are_read_kind():
    assert TOOL_KINDS["switch_view"] == "read"
    assert TOOL_KINDS["navigate_to_well"] == "read"
    assert TOOL_KINDS["open_settings"] == "read"


def test_tool_schemas_have_required_fields():
    schemas = tool_schemas()
    for schema in schemas:
        fn = schema["function"]
        assert "name" in fn
        assert "description" in fn
        assert "parameters" in fn
        assert fn["parameters"]["type"] == "object"


# ── Context tools ─────────────────────────────────────────────────────────────

def test_get_current_user(workflow_client):
    result = execute_tool("get_current_user", {})
    assert "user_id" in result
    assert "username" in result


def test_get_app_context_returns_project(workflow_client):
    result = execute_tool("get_app_context", {})
    assert "project" in result
    assert result["project"].get("project_id") or result["project"].get("name")


def test_get_project_inventory(workflow_client):
    result = execute_tool("get_project_inventory", {})
    assert "wells" in result
    assert result["wells"] >= 2
    assert "curves" in result


# ── Well / dataset / curve ────────────────────────────────────────────────────

def test_list_wells_returns_seeded_wells(workflow_client):
    result = execute_tool("list_wells", {})
    assert len(result["wells"]) >= 2
    names = [w["well_name"] for w in result["wells"]]
    assert "A-1" in names


def test_list_datasets_for_well(workflow_client):
    wells = execute_tool("list_wells", {})["wells"]
    well_id = wells[0]["well_id"]
    result = execute_tool("list_datasets", {"well_id": well_id})
    assert isinstance(result["datasets"], list)


def test_list_curves_for_well(workflow_client):
    wells = execute_tool("list_wells", {})["wells"]
    well_id = wells[0]["well_id"]
    result = execute_tool("list_curves", {"well_id": well_id})
    assert isinstance(result["curves"], list)
    assert len(result["curves"]) >= 1


def test_list_measurements(workflow_client):
    result = execute_tool("list_measurements", {})
    # May be empty in this fixture but should not error
    assert "measurements" in result


# ── Curve data tools ──────────────────────────────────────────────────────────

def test_get_well_depth_range(workflow_client):
    wells = execute_tool("list_wells", {})["wells"]
    well_id = wells[0]["well_id"]
    result = execute_tool("get_well_depth_range", {"well_id": well_id})
    # Should return a dict with depth info; may raise FileNotFoundError for empty wells
    assert isinstance(result, dict)


def test_read_curve_data(workflow_client):
    wells = execute_tool("list_wells", {})["wells"]
    well_id = wells[0]["well_id"]
    curves = execute_tool("list_curves", {"well_id": well_id})["curves"]
    if not curves:
        pytest.skip("No curves in fixture")
    curve_id = curves[0]["curve_id"]
    result = execute_tool("read_curve_data", {"curve_id": curve_id})
    assert isinstance(result, dict)


def test_get_curve_display_defaults(workflow_client):
    result = execute_tool("get_curve_display_defaults", {"curve_name": "GR", "existing_colors": []})
    assert isinstance(result, dict)


def test_get_well_auto_layout(workflow_client):
    wells = execute_tool("list_wells", {})["wells"]
    well_id = wells[0]["well_id"]
    result = execute_tool("get_well_auto_layout", {"well_id": well_id})
    assert isinstance(result, dict)


def test_get_pwls_status(workflow_client):
    result = execute_tool("get_pwls_status", {})
    assert isinstance(result, dict)


# ── Rename tools ──────────────────────────────────────────────────────────────

def test_rename_well_success(workflow_client):
    wells = execute_tool("list_wells", {})["wells"]
    well = wells[0]
    result = execute_tool("rename_well", {"well_id": well["well_id"], "new_name": "Renamed-Well"})
    assert result["status"] == "success"
    assert result["new_name"] == "Renamed-Well"


def test_rename_well_not_found(workflow_client):
    result = execute_tool("rename_well", {"well_id": str(uuid.uuid4()), "new_name": "X"})
    assert result["status"] == "error"


def test_rename_well_empty_name(workflow_client):
    wells = execute_tool("list_wells", {})["wells"]
    result = execute_tool("rename_well", {"well_id": wells[0]["well_id"], "new_name": ""})
    assert result["status"] == "error"


def test_rename_curve_success(workflow_client):
    wells = execute_tool("list_wells", {})["wells"]
    well_id = wells[0]["well_id"]
    curves = execute_tool("list_curves", {"well_id": well_id})["curves"]
    if not curves:
        pytest.skip("No curves")
    result = execute_tool("rename_curve", {"curve_id": curves[0]["curve_id"], "new_name": "GR_RENAMED"})
    assert result["status"] == "success"


# ── Zone tools ────────────────────────────────────────────────────────────────

def test_zone_dataset_lifecycle(workflow_client):
    wells = execute_tool("list_wells", {})["wells"]
    well_id = wells[0]["well_id"]

    # Create
    created = execute_tool("create_zone_dataset", {
        "well_id": well_id, "name": "TestZones", "kind": "zonation",
        "envelope_top_md": 1000.0, "envelope_base_md": 1002.0,
    })
    assert created["status"] == "success"
    ds_id = created["id"]

    # List
    listed = execute_tool("list_zone_datasets", {"well_id": well_id})
    ids = [d["id"] for d in listed["zone_datasets"]]
    assert ds_id in ids

    # Get
    got = execute_tool("get_zone_dataset", {"dataset_id": ds_id})
    assert got["id"] == ds_id

    # Patch
    patched = execute_tool("patch_zone_dataset", {"dataset_id": ds_id, "name": "RenamedZones"})
    assert patched["status"] == "success"

    # Journal
    journal = execute_tool("get_zone_journal", {"dataset_id": ds_id})
    assert "journal" in journal

    # Delete
    deleted = execute_tool("delete_zone_dataset", {"dataset_id": ds_id})
    assert deleted["status"] == "success"


# ── Canvas tools ──────────────────────────────────────────────────────────────

def test_canvas_lifecycle(workflow_client):
    canvas_id = str(uuid.uuid4())

    # Create
    created = execute_tool("create_canvas", {
        "canvas_id": canvas_id,
        "name": "Agent Test Canvas",
        "canvas_json": {"nodes": [], "edges": []},
    })
    assert created["canvas_id"] == canvas_id

    # List
    listed = execute_tool("list_canvases", {})
    canvas_ids = [c["canvas_id"] for c in listed["canvases"]]
    assert canvas_id in canvas_ids

    # Get
    got = execute_tool("get_canvas", {"canvas_id": canvas_id})
    assert got["name"] == "Agent Test Canvas"

    # Update
    updated = execute_tool("update_canvas", {
        "canvas_id": canvas_id,
        "name": "Renamed Canvas",
        "canvas_json": {"nodes": [{"id": "n1"}], "edges": []},
    })
    assert updated["name"] == "Renamed Canvas"

    # Delete
    deleted = execute_tool("delete_canvas", {"canvas_id": canvas_id})
    assert deleted["status"] == "success"


# ── Inventory / catalog tools ─────────────────────────────────────────────────

def test_resolve_columns(workflow_client):
    result = execute_tool("resolve_columns", {"columns": ["GR", "RHOB", "DT"], "dataset_type": "log"})
    assert "mapping" in result


def test_browse_pwls_root(workflow_client):
    result = execute_tool("browse_pwls", {})
    assert "items" in result
    assert isinstance(result["items"], list)


# ── UI action tools ───────────────────────────────────────────────────────────

def test_switch_view_returns_ui_action(workflow_client):
    result = execute_tool("switch_view", {"view": "wellCanvas"})
    assert result["ui_action"] is True
    assert result["action"] == "switch_view"
    assert result["params"]["view"] == "wellCanvas"


def test_navigate_to_well_returns_ui_action(workflow_client):
    result = execute_tool("navigate_to_well", {"well_id": "abc", "well_name": "Well A"})
    assert result["ui_action"] is True
    assert result["action"] == "navigate_to_well"


def test_open_settings_returns_ui_action(workflow_client):
    result = execute_tool("open_settings", {})
    assert result["ui_action"] is True


# ── Workflow tools (existing, smoke check) ────────────────────────────────────

def test_preview_workflow_with_new_spec(workflow_client):
    spec = {
        "name": "Expanded Tool Test",
        "nodes": [
            {"id": "scope", "type": "scope", "config": {
                "query": {"wells": {"name_in": ["A-1"]}, "curves": {"mnemonics": ["GR"]}}
            }},
            {"id": "vsh", "type": "vshale", "config": {"method": "linear"}},
        ],
        "edges": [{"sourceNodeId": "scope", "sourcePortId": "scope",
                   "targetNodeId": "vsh", "targetPortId": "scope"}],
    }
    result = execute_tool("preview_workflow", {"spec": spec})
    assert result["status"] == "done"


def test_unknown_tool_raises():
    with pytest.raises(KeyError, match="Unknown tool"):
        execute_tool("nonexistent_tool_xyz", {})
