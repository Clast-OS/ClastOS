from __future__ import annotations

from pathlib import Path

from .models import UserNodeContract
from .record import UserNodeRecord


def to_record(
    contract_path: Path,
    scope: str,
    contract: UserNodeContract,
    python_path: Path,
    wiki_path: str | None,
    code_hash: str | None,
    errors: list[str],
) -> UserNodeRecord:
    valid = len(errors) == 0
    agent_visible = valid and contract.active and bool(wiki_path)
    return UserNodeRecord(
        id=contract.id, name=contract.name, category=contract.category, scope=scope,
        version=contract.version, code_hash=code_hash, python_entry=contract.python_entry,
        python_path=str(python_path), contract_path=str(contract_path), inputs=contract.inputs,
        outputs=contract.outputs, params=contract.params, methods=contract.methods,
        wiki_page_path=wiki_path,
        active=contract.active, valid=valid, errors=errors,
        agent_execution_permission=contract.agent_execution_permission,
        agent_visible=agent_visible,
    )
