from __future__ import annotations

import json
import re
from pathlib import Path

from .load import load_contract
from .models import UserNodeContract
from .paths import project_user_nodes_path
from .record import UserNodeRecord
from .source_files import write_sources

SAFE_ID = re.compile(r"^[a-zA-Z0-9_-]+$")


def save_project_contract(contract: UserNodeContract) -> UserNodeRecord:
    root = project_user_nodes_path()
    if root is None:
        raise ValueError("No active project is open.")
    _validate_id(contract.id)
    target_dir = root / contract.id
    target_dir.mkdir(parents=True, exist_ok=True)
    contract = _relative_paths(contract, target_dir)
    write_sources(target_dir, contract.python_path, contract.python_source,
                  contract.wiki_page_path, contract.wiki_source)
    path = target_dir / f"{contract.id}.node.json"
    path.write_text(_payload(contract), encoding="utf-8")
    return load_contract(path, "project")


def _validate_id(node_id: str) -> None:
    if not SAFE_ID.match(node_id):
        raise ValueError("Node id may only contain letters, numbers, underscores, and hyphens.")


def _payload(contract: UserNodeContract) -> str:
    data = contract.model_dump(mode="json", exclude_none=True,
                               exclude={"python_source", "wiki_source"})
    return json.dumps(data, indent=2, sort_keys=True) + "\n"


def _relative_paths(contract: UserNodeContract, root: Path) -> UserNodeContract:
    return contract.model_copy(update={
        "python_path": _relative_path(contract.python_path, root),
        "wiki_page_path": _relative_path(contract.wiki_page_path, root)
        if contract.wiki_page_path else None,
    })


def _relative_path(value: str, root: Path) -> str:
    path = Path(value)
    if not path.is_absolute():
        return value
    try:
        return str(path.resolve().relative_to(root.resolve()))
    except ValueError as exc:
        raise ValueError("Source paths must stay inside the user-node folder.") from exc
