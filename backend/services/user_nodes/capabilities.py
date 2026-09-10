from __future__ import annotations

from .registry import list_user_nodes
from .skill_doc import parse_skill_doc


def list_capabilities(active_only: bool = True) -> list[dict]:
    rows = []
    for node in list_user_nodes():
        if active_only and not (node.active and node.valid):
            continue
        rows.append(_capability(node))
    return rows


def search_capabilities(query: dict) -> list[dict]:
    intent = _lower(query.get("intent"))
    method = _lower(query.get("method"))
    measurement = _lower(query.get("output_measurement") or query.get("measurement"))
    result = []
    for item in list_capabilities():
        if intent and _lower(item.get("intent")) != intent:
            continue
        if method and method not in _lower(item.get("method")):
            continue
        if measurement and measurement not in {_lower(v) for v in item["output_measurements"]}:
            continue
        result.append(item)
    return result


def _capability(node) -> dict:
    doc = parse_skill_doc(node.python_path)
    return {
        "node_id": node.id,
        "node_type": f"user_node:{node.id}",
        "name": node.name,
        "scope": node.scope,
        "active": node.active,
        "valid": node.valid,
        "agent_visible": node.agent_visible,
        "permission": node.agent_execution_permission,
        "intent": doc["intent"] or _intent_from_outputs(node),
        "method": doc["method"],
        "scope_modes": doc["scope_modes"],
        "supports_per_zone": "per_zone" in doc["scope_modes"],
        "input_measurements": _requirements(node, "measurements"),
        "input_curve_names": _requirements(node, "curve_names"),
        "output_measurements": [o.measurement for o in node.outputs if o.measurement],
        "outputs": [o.model_dump() for o in node.outputs],
        "params": [p.model_dump() for p in node.params],
        "skill_doc": doc,
    }


def _requirements(node, key: str) -> list[str]:
    values = []
    for item in node.inputs:
        values.extend(getattr(item.requirements, key))
    return [value for value in values if value]


def _intent_from_outputs(node) -> str:
    values = {_lower(o.measurement) for o in node.outputs if o.measurement}
    return "calculate_volume_of_shale" if "volume_of_shale" in values else ""


def _lower(value) -> str:
    return str(value or "").strip().lower()
