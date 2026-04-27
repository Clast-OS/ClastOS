from __future__ import annotations

from pathlib import Path

from .load import load_contract
from .paths import library_roots
from .record import UserNodeRecord


def list_user_nodes() -> list[UserNodeRecord]:
    nodes: dict[str, UserNodeRecord] = {}
    for scope, root in library_roots():
        for path in _contract_files(root):
            record = load_contract(path, scope)
            nodes[record.id] = record
    return sorted(nodes.values(), key=lambda item: (item.name.lower(), item.scope))


def get_user_node(node_id: str) -> UserNodeRecord | None:
    return next((node for node in list_user_nodes() if node.id == node_id), None)


def _contract_files(root: Path) -> list[Path]:
    if not root.exists():
        return []
    return sorted(root.rglob("*.node.json"))
