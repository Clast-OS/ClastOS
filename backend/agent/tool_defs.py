from __future__ import annotations

from typing import Any, List, Optional

from agent.model_tool_schema import model_tool_schema
from services.petrophysics_operator import VshaleOperatorInput

# Maps tool name -> action kind for approval routing
TOOL_KINDS: dict[str, str] = {
    # ── Context & project ────────────────────────────────────────────────────
    "get_app_context": "read",
    "get_current_user": "read",
    "list_projects": "read",
    "open_project": "write",
    "close_project": "write",
    "read_project_metadata": "read",
    # ── Well / dataset / curve inventory ────────────────────────────────────
    "list_wells": "read",
    "list_datasets": "read",
    "list_curves": "read",
    "list_measurements": "read",
    # ── Project item deletes ─────────────────────────────────────────────────
    "delete_well": "destructive",
    "delete_dataset": "destructive",
    "delete_curve": "destructive",
    # ── Curve data & metadata ────────────────────────────────────────────────
    "read_curve_data": "read",
    "get_well_depth_range": "read",
    "get_curve_display_defaults": "read",
    "get_well_auto_layout": "read",
    "get_pwls_status": "read",
    "sync_pwls": "write",
    # ── Scope & workflow ─────────────────────────────────────────────────────
    "scope_oracle": "read",
    "get_workflow_manifest": "read",
    "get_workflow_run": "read",
    "set_scope_selection": "read",
    "get_scope_output": "read",
    "preview_workflow": "read",
    "commit_workflow": "write",
    "calculate_vshale": "operator",
    # ── Zones ────────────────────────────────────────────────────────────────
    "list_zone_datasets": "read",
    "get_zone_dataset": "read",
    "create_zone_dataset": "write",
    "patch_zone_dataset": "write",
    "delete_zone_dataset": "destructive",
    "edit_zones": "write",
    "undo_zone_edit": "write",
    "get_zone_journal": "read",
    # ── Vault ────────────────────────────────────────────────────────────────
    "store_vault_file": "write",
    "verify_vault_file": "read",
    "list_vault_files": "read",
    # ── Loading / import ─────────────────────────────────────────────────────
    "analyze_las": "read",
    "commit_import": "write",
    # ── Inventory & catalog ──────────────────────────────────────────────────
    "get_project_inventory": "read",
    "resolve_columns": "read",
    "learn_alias": "write",
    "browse_pwls": "read",
    # ── Crossplot ────────────────────────────────────────────────────────────
    "get_crossplot_data": "read",
    "resolve_crossplot_curve": "read",
    "get_mineral_lines": "read",
    # ── Canvases ─────────────────────────────────────────────────────────────
    "list_canvases": "read",
    "get_canvas": "read",
    "create_canvas": "write",
    "update_canvas": "write",
    "delete_canvas": "destructive",
    # ── Writes ───────────────────────────────────────────────────────────────
    "rename_well": "write",
    "rename_dataset": "write",
    "rename_curve": "write",
    "rename_zone_dataset": "write",
    "update_curve_measurement": "write",
    # ── UI actions ───────────────────────────────────────────────────────────
    "switch_view": "read",
    "navigate_to_well": "read",
    "open_import_wizard": "read",
    "open_settings": "read",
    "open_agent_panel": "read",
}


def manifest() -> list[dict[str, Any]]:
    return [{"name": name, "kind": kind} for name, kind in TOOL_KINDS.items()]


def _workflow_spec_schema(description: str) -> dict:
    node_schema = {
        "type": "object",
        "properties": {
            "id": {"type": "string", "description": "Unique node identifier (e.g. 'scope_node', 'vshale_node')"},
            "type": {"type": "string", "description": "Node type from get_workflow_manifest (e.g. 'scope', 'vshale')"},
            "config": {"type": "object", "description": "Node configuration key/value pairs"},
            "skill": {"type": "string"},
            "outputConfig": {
                "type": "object",
                "properties": {
                    "datasetName": {"type": "string"},
                    "suffix": {"type": "string"},
                    "onConflict": {"type": "string", "enum": ["overwrite", "skip", "error"]},
                },
            },
        },
        "required": ["id", "type"],
    }
    edge_schema = {
        "type": "object",
        "properties": {
            "sourceNodeId": {"type": "string", "description": "ID of the source node"},
            "sourcePortId": {"type": "string", "description": "Output port name on the source node"},
            "targetNodeId": {"type": "string", "description": "ID of the target node"},
            "targetPortId": {"type": "string", "description": "Input port name on the target node"},
        },
        "required": ["sourceNodeId", "sourcePortId", "targetNodeId", "targetPortId"],
    }
    return {
        "type": "object",
        "description": description,
        "properties": {
            "name": {"type": "string"},
            "nodes": {"type": "array", "items": node_schema, "description": "MUST be an array, not an object"},
            "edges": {"type": "array", "items": edge_schema, "description": "MUST be an array, not an object"},
        },
        "required": ["nodes"],
    }


def tool_schemas() -> list[dict[str, Any]]:
    def fn(name: str, description: str, props: dict, required: Optional[List[str]] = None) -> dict:
        params: dict[str, Any] = {"type": "object", "properties": props}
        if required:
            params["required"] = required
        return {"type": "function", "function": {"name": name, "description": description, "parameters": params}}

    return [
        # ── Context ───────────────────────────────────────────────────────────
        fn("get_app_context", "Get the active project, its path, and the current user.", {}),
        fn("get_current_user", "Get the authenticated user in the current session.", {}),
        fn("list_projects", "Discover ClastOS projects under a directory path.",
           {"path": {"type": "string", "description": "Filesystem path to search"}}, ["path"]),
        fn("open_project", "Open a ClastOS project by its file path. Requires approval.",
           {"project_path": {"type": "string", "description": "Absolute path to the project folder or .duckdb file"}}, ["project_path"]),
        fn("close_project", "Close the currently open project. Requires approval.", {}),
        fn("read_project_metadata", "Read metadata (name, unit system, well count) for a project path.",
           {"path": {"type": "string", "description": "Project folder path"}}, ["path"]),

        # ── Wells & datasets ─────────────────────────────────────────────────
        fn("list_wells", "List all wells in the active project with their datasets.", {}),
        fn("list_datasets", "List datasets for a specific well.",
           {"well_id": {"type": "string", "description": "Well UUID"}}),
        fn("list_curves", "List curves for a specific well.",
           {"well_id": {"type": "string", "description": "Well UUID"}}),
        fn("list_measurements", "List all known PWLS measurement types.", {}),
        fn("delete_well", "Soft-delete a well and all its data. Destructive — requires approval.",
           {"well_id": {"type": "string", "description": "Well UUID"}}, ["well_id"]),
        fn("delete_dataset", "Hard-delete a dataset and its curves. Destructive — requires approval.",
           {"dataset_id": {"type": "string", "description": "Dataset UUID"}}, ["dataset_id"]),
        fn("delete_curve", "Hard-delete a single curve. Destructive — requires approval.",
           {"curve_id": {"type": "string", "description": "Curve UUID"}}, ["curve_id"]),

        # ── Curve data & metadata ────────────────────────────────────────────
        fn("read_curve_data", "Read raw depth/value pairs for a curve.",
           {"curve_id": {"type": "string"},
            "depth_from": {"type": "number", "description": "Optional depth range start"},
            "depth_to": {"type": "number", "description": "Optional depth range end"},
            "max_points": {"type": "integer", "description": "Max points to return (default 1000)"}},
           ["curve_id"]),
        fn("get_well_depth_range", "Get the depth range (top, base) for a well.",
           {"well_id": {"type": "string"}}, ["well_id"]),
        fn("get_curve_display_defaults", "Get display defaults (color, scale) for a curve name.",
           {"curve_name": {"type": "string"}, "existing_colors": {"type": "array", "items": {"type": "string"}}},
           ["curve_name"]),
        fn("get_well_auto_layout", "Get the auto-layout track configuration for a well.",
           {"well_id": {"type": "string"}}, ["well_id"]),
        fn("get_pwls_status", "Get PWLS sync status for the active project.", {}),
        fn("sync_pwls", "Synchronize PWLS properties for the active project. Requires approval.", {}),

        # ── Scope & workflow ─────────────────────────────────────────────────
        fn("scope_oracle", "Query available well/curve combinations for a given log axis.",
           {"axis": {"type": "string", "description": "'measurement' or 'mnemonic'"},
            "value": {"type": "string", "description": "Measurement type or mnemonic to resolve"}}),
        fn("get_workflow_manifest", "Get all available workflow node types with their port definitions.", {}),
        fn("get_workflow_run", "Fetch a previously executed workflow run by run_id.",
           {"run_id": {"type": "string"}}, ["run_id"]),
        fn("set_scope_selection", "Store a scope selection for a subsequent workflow run.",
           {"selection": {"type": "object"}, "requirement": {"type": "object"}}, ["selection", "requirement"]),
        fn("get_scope_output", "Get resolved scope output from a completed workflow run.",
           {"run_id": {"type": "string"}}, ["run_id"]),
        fn("preview_workflow", "Run a workflow in read-only preview mode. Write nodes are blocked.",
           {"spec": _workflow_spec_schema("Workflow spec — nodes is a LIST of node objects; edges is a LIST of edge objects.")}, ["spec"]),
        fn("commit_workflow", "Execute a workflow and save results to the project. Requires approval.",
           {"spec": _workflow_spec_schema("Workflow spec including write-enabled output nodes — nodes is a LIST; edges is a LIST.")}, ["spec"]),
        model_tool_schema(
            "calculate_vshale",
            "Run Vshale across one well or multiple wells without building a workflow graph manually.",
            VshaleOperatorInput,
        ),

        # ── Zones ────────────────────────────────────────────────────────────
        fn("list_zone_datasets", "List zone datasets for a well.",
           {"well_id": {"type": "string"}}, ["well_id"]),
        fn("get_zone_dataset", "Get a single zone dataset by ID.",
           {"dataset_id": {"type": "string"}}, ["dataset_id"]),
        fn("create_zone_dataset", "Create a new zone dataset for a well. Requires approval.",
           {"well_id": {"type": "string"}, "name": {"type": "string"},
            "kind": {"type": "string", "enum": ["zonation", "unassigned"]},
            "envelope_top_md": {"type": "number"}, "envelope_base_md": {"type": "number"},
            "description": {"type": "string"}}, ["well_id", "name"]),
        fn("patch_zone_dataset", "Update zone dataset metadata. Requires approval.",
           {"dataset_id": {"type": "string"}, "name": {"type": "string"},
            "description": {"type": "string"}}, ["dataset_id"]),
        fn("delete_zone_dataset", "Delete a zone dataset. Destructive — requires approval.",
           {"dataset_id": {"type": "string"}}, ["dataset_id"]),
        fn("edit_zones", "Apply zone edit operations (add/split/merge/delete intervals). Requires approval.",
           {"dataset_id": {"type": "string"},
            "ops": {"type": "array", "description": "List of zone operation objects"},
            "base_seq": {"type": "integer", "description": "Expected sequence number for OCC check"},
            "actor": {"type": "string"}}, ["dataset_id", "ops"]),
        fn("undo_zone_edit", "Undo the last zone edit. Requires approval.",
           {"dataset_id": {"type": "string"}, "actor": {"type": "string"}}, ["dataset_id"]),
        fn("get_zone_journal", "Get the audit journal for a zone dataset.",
           {"dataset_id": {"type": "string"},
            "limit": {"type": "integer"}, "offset": {"type": "integer"}}, ["dataset_id"]),

        # ── Vault ────────────────────────────────────────────────────────────
        fn("store_vault_file", "Store a file in the project vault. Requires approval.",
           {"source_file_path": {"type": "string"}, "well_id": {"type": "string"}}, ["source_file_path"]),
        fn("verify_vault_file", "Verify a vault file by its file_id.",
           {"file_id": {"type": "string"}}, ["file_id"]),
        fn("list_vault_files", "List all files stored in the project vault.", {}),

        # ── Loading / import ─────────────────────────────────────────────────
        fn("analyze_las", "Analyze a LAS file and return parsed header and curve metadata.",
           {"vault_file_path": {"type": "string", "description": "Vault-relative path to the LAS file"}}, ["vault_file_path"]),
        fn("commit_import", "Commit a parsed dataset import into the project. Requires approval.",
           {"dataset_type": {"type": "string"},
            "file_name": {"type": "string"},
            "well_id": {"type": "string"},
            "columns": {"type": "array", "items": {"type": "string"}},
            "mapping": {"type": "array"},
            "rows": {"type": "array"}},
           ["dataset_type", "file_name", "columns", "mapping", "rows"]),

        # ── Inventory & catalog ──────────────────────────────────────────────
        fn("get_project_inventory", "Get counts of wells, datasets, curves, and other entities in the active project.", {}),
        fn("resolve_columns", "Resolve import column names to PWLS measurement types.",
           {"columns": {"type": "array", "items": {"type": "string"}},
            "dataset_type": {"type": "string"}}, ["columns"]),
        fn("learn_alias", "Teach the system that a column name maps to a PWLS measurement.",
           {"original_name": {"type": "string"}, "standard_mnemonic": {"type": "string"},
            "source": {"type": "string"}}, ["original_name", "standard_mnemonic"]),
        fn("browse_pwls", "Browse the PWLS property tree. Pass parent_id to navigate.",
           {"parent_id": {"type": "string", "description": "Parent property ID, or omit for root"}}),

        # ── Crossplot ────────────────────────────────────────────────────────
        fn("get_crossplot_data", "Fetch crossplot data for X/Y curve pairs across wells.",
           {"well_ids": {"type": "string", "description": "Comma-separated well UUIDs"},
            "x_curve": {"type": "string"}, "y_curve": {"type": "string"},
            "color_curve": {"type": "string"},
            "depth_from": {"type": "number"}, "depth_to": {"type": "number"}},
           ["well_ids", "x_curve", "y_curve"]),
        fn("resolve_crossplot_curve", "Resolve a curve name to available datasets in the project.",
           {"term": {"type": "string"}, "well_ids": {"type": "array", "items": {"type": "string"}}},
           ["term"]),
        fn("get_mineral_lines", "Get mineral lines for a crossplot axis pair.",
           {"x_curve": {"type": "string"}, "y_curve": {"type": "string"}}, ["x_curve", "y_curve"]),

        # ── Canvases ─────────────────────────────────────────────────────────
        fn("list_canvases", "List all canvas documents in the active project.", {}),
        fn("get_canvas", "Get a canvas document by ID.",
           {"canvas_id": {"type": "string"}}, ["canvas_id"]),
        fn("create_canvas", "Create a new canvas document. Requires approval.",
           {"canvas_id": {"type": "string"}, "name": {"type": "string"},
            "canvas_json": {"type": "object"}}, ["canvas_id", "name", "canvas_json"]),
        fn("update_canvas", "Update an existing canvas document. Requires approval.",
           {"canvas_id": {"type": "string"}, "name": {"type": "string"},
            "canvas_json": {"type": "object"}}, ["canvas_id", "name", "canvas_json"]),
        fn("delete_canvas", "Delete a canvas document. Destructive — requires approval.",
           {"canvas_id": {"type": "string"}}, ["canvas_id"]),

        # ── Renames & measurement ────────────────────────────────────────────
        fn("rename_well", "Rename a well. Requires approval.",
           {"well_id": {"type": "string"}, "new_name": {"type": "string"}}, ["well_id", "new_name"]),
        fn("rename_dataset", "Rename a dataset. Requires approval.",
           {"dataset_id": {"type": "string"}, "new_name": {"type": "string"}}, ["dataset_id", "new_name"]),
        fn("rename_curve", "Rename a curve. Requires approval.",
           {"curve_id": {"type": "string"}, "new_name": {"type": "string"}}, ["curve_id", "new_name"]),
        fn("rename_zone_dataset", "Rename a zone dataset. Requires approval.",
           {"dataset_id": {"type": "string"}, "new_name": {"type": "string"}}, ["dataset_id", "new_name"]),
        fn("update_curve_measurement", "Set or clear the PWLS measurement type for a curve. Requires approval.",
           {"curve_id": {"type": "string"},
            "measurement": {"type": ["string", "null"], "description": "PWLS measurement name or null to clear"}},
           ["curve_id"]),

        # ── UI actions ───────────────────────────────────────────────────────
        fn("switch_view", "Switch the main app view.",
           {"view": {"type": "string", "enum": ["home", "wellCanvas", "analysis", "workflow", "settings"]}},
           ["view"]),
        fn("navigate_to_well", "Open and navigate to a specific well in the Well Canvas view.",
           {"well_id": {"type": "string"}, "well_name": {"type": "string"}}, ["well_id"]),
        fn("open_import_wizard", "Open the Import Wizard panel.", {}),
        fn("open_settings", "Open the Settings panel.", {}),
        fn("open_agent_panel", "Open or focus the Agent panel.", {}),
    ]
