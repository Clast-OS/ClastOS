from __future__ import annotations

import json
from pathlib import Path

from pydantic import ValidationError

from .hash_code import sha256_file
from .models import UserNodeContract
from .python_check import has_entrypoint
from .record import UserNodeRecord
from .load_record import to_record


def load_contract(path: Path, scope: str) -> UserNodeRecord:
    try:
        contract = UserNodeContract.model_validate(json.loads(path.read_text()))
        return _record(path, scope, contract)
    except (OSError, json.JSONDecodeError, ValidationError) as exc:
        return _invalid(path, scope, str(exc))


def _record(path: Path, scope: str, contract: UserNodeContract) -> UserNodeRecord:
    errors: list[str] = []
    python_path = _resolve(path, contract.python_path)
    wiki_path = _resolve_optional(path, contract.wiki_page_path)
    code_hash = None
    if not python_path.exists():
        errors.append("Python file does not exist.")
    else:
        code_hash = sha256_file(python_path)
        _check_entrypoint(python_path, contract.python_entry, errors)
    return to_record(path, scope, contract, python_path, wiki_path, code_hash, errors)


def _check_entrypoint(path: Path, entry: str, errors: list[str]) -> None:
    try:
        if not has_entrypoint(path, entry):
            errors.append(f"Python entrypoint `{entry}(context, inputs, params)` not found.")
    except SyntaxError as exc:
        errors.append(f"Python syntax error: {exc.msg}.")


def _resolve(path: Path, value: str) -> Path:
    candidate = Path(value).expanduser()
    return candidate if candidate.is_absolute() else path.parent / candidate


def _resolve_optional(path: Path, value: str | None) -> str | None:
    if not value:
        return None
    return str(_resolve(path, value))


def _invalid(path: Path, scope: str, error: str) -> UserNodeRecord:
    return UserNodeRecord(id=path.stem, name=path.stem, category="User", scope=scope, version="",
                          code_hash=None, python_entry="run", python_path="", contract_path=str(path),
                          active=False, valid=False, errors=[error], agent_execution_permission="prepare_only",
                          agent_visible=False)
