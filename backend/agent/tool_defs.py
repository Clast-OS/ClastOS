from typing import Any


def manifest() -> list[dict[str, Any]]:
    return [
        {"name": "get_app_context", "kind": "read"},
        {"name": "list_wells", "kind": "read"},
        {"name": "list_datasets", "kind": "read"},
        {"name": "list_curves", "kind": "read"},
        {"name": "scope_oracle", "kind": "read"},
    ]


def tool_schemas() -> list[dict[str, Any]]:
    return [
        {"type": "function", "function": {"name": "get_app_context", "description": "Get current project and user context", "parameters": {"type": "object", "properties": {}}}},
        {"type": "function", "function": {"name": "list_wells", "description": "List project wells", "parameters": {"type": "object", "properties": {}}}},
        {"type": "function", "function": {"name": "list_datasets", "description": "List datasets for a well", "parameters": {"type": "object", "properties": {"well_id": {"type": "string"}}}}},
        {"type": "function", "function": {"name": "list_curves", "description": "List curves for a well", "parameters": {"type": "object", "properties": {"well_id": {"type": "string"}}}}},
        {"type": "function", "function": {"name": "scope_oracle", "description": "Resolve scope oracle universe", "parameters": {"type": "object", "properties": {"axis": {"type": "string"}, "value": {"type": "string"}}}}},
    ]
