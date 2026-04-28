from __future__ import annotations

from workflow.nodes import NODE_DEFS
from workflow.nodes.user_node import build_user_node_def, is_user_node_type


def get_node_def(node_type: str):
    if is_user_node_type(node_type):
        return build_user_node_def(node_type)
    return NODE_DEFS.get(node_type)


def get_manifest() -> list[dict[str, object]]:
    return [
        {
            "type": node.type,
            "inputs": [port.__dict__ for port in node.inputs],
            "outputs": [port.__dict__ for port in node.outputs],
            "default_skill": node.default_skill,
        }
        for node in NODE_DEFS.values()
    ]
