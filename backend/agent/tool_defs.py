from typing import Any


def manifest() -> list[dict[str, Any]]:
    return [
        {"name": "get_app_context", "kind": "read"},
        {"name": "list_wells", "kind": "read"},
        {"name": "list_datasets", "kind": "read"},
        {"name": "list_curves", "kind": "read"},
        {"name": "scope_oracle", "kind": "read"},
        {"name": "get_workflow_manifest", "kind": "read"},
        {"name": "run_workflow", "kind": "read"},
        {"name": "get_workflow_run", "kind": "read"},
    ]


def tool_schemas() -> list[dict[str, Any]]:
    return [
        {"type": "function", "function": {"name": "get_app_context", "description": "Get current project and user context", "parameters": {"type": "object", "properties": {}}}},
        {"type": "function", "function": {"name": "list_wells", "description": "List project wells", "parameters": {"type": "object", "properties": {}}}},
        {"type": "function", "function": {"name": "list_datasets", "description": "List datasets for a well", "parameters": {"type": "object", "properties": {"well_id": {"type": "string"}}}}},
        {"type": "function", "function": {"name": "list_curves", "description": "List curves for a well", "parameters": {"type": "object", "properties": {"well_id": {"type": "string"}}}}},
        {"type": "function", "function": {"name": "scope_oracle", "description": "Resolve scope oracle universe", "parameters": {"type": "object", "properties": {"axis": {"type": "string"}, "value": {"type": "string"}}}}},
        {"type": "function", "function": {"name": "get_workflow_manifest", "description": "Get available workflow node types and ports", "parameters": {"type": "object", "properties": {}}}},
        {"type": "function", "function": {"name": "run_workflow", "description": "Run a read-only workflow spec preview. Write-enabled nodes are blocked until approvals exist.", "parameters": {"type": "object", "properties": {"spec": {"type": "object"}}}}},
        {"type": "function", "function": {"name": "get_workflow_run", "description": "Fetch a previously executed workflow run record", "parameters": {"type": "object", "properties": {"run_id": {"type": "string"}}}}},
    ]
