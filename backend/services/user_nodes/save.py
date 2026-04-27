from __future__ import annotations

import json
import re
from pathlib import Path

from .load import load_contract
from .models import UserNodeContract
from .paths import project_user_nodes_path
from .record import UserNodeRecord

SAFE_ID = re.compile(r"^[a-zA-Z0-9_-]+$")


def save_project_contract(contract: UserNodeContract) -> UserNodeRecord:
    root = project_user_nodes_path()
    if root is None:
        raise ValueError("No active project is open.")
    _validate_id(contract.id)
    target_dir = root / contract.id
    target_dir.mkdir(parents=True, exist_ok=True)
    path = target_dir / f"{contract.id}.node.json"
    path.write_text(_payload(contract), encoding="utf-8")
    return load_contract(path, "project")


def _validate_id(node_id: str) -> None:
    if not SAFE_ID.match(node_id):
        raise ValueError("Node id may only contain letters, numbers, underscores, and hyphens.")


def _payload(contract: UserNodeContract) -> str:
    data = contract.model_dump(mode="json", exclude_none=True)
    return json.dumps(data, indent=2, sort_keys=True) + "\n"
