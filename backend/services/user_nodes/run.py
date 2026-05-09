from __future__ import annotations

import time

from .output_validate import validate_outputs
from .registry import get_user_node
from .run_models import UserNodeRunInput, UserNodeRunResult
from .subprocess_runner import run_python, warm_python


def run_user_node(node_id: str, request: UserNodeRunInput) -> UserNodeRunResult:
    node = get_user_node(node_id)
    if node is None:
        raise ValueError("User node not found.")
    _assert_runnable(node)
    start = time.time()
    result = run_python(
        node.python_path,
        node.python_entry,
        request.model_dump(),
        request.timeout_seconds,
    )
    duration_ms = (time.time() - start) * 1000.0
    if result.get("status") != "done":
        return UserNodeRunResult(node_id=node.id, status="error",
                                 console=result.get("console"),
                                 traceback=result.get("traceback"), duration_ms=duration_ms)
    outputs = result.get("outputs")
    errors = [] if isinstance(outputs, dict) else ["User node must return a dictionary."]
    if isinstance(outputs, dict):
        errors.extend(validate_outputs(node, outputs))
    return UserNodeRunResult(node_id=node.id, status="done" if not errors else "invalid_output",
                             outputs=outputs if isinstance(outputs, dict) else None,
                             console=result.get("console"),
                             duration_ms=duration_ms, validation_errors=errors)


def warm_user_node(node_id: str) -> dict[str, str]:
    node = get_user_node(node_id)
    if node is None:
        raise ValueError("User node not found.")
    _assert_runnable(node)
    warm_python(node.python_path, node.python_entry)
    return {"status": "done"}


def _assert_runnable(node) -> None:
    if not node.valid:
        raise ValueError("User node is invalid.")
    if not node.active:
        raise ValueError("User node is inactive.")
