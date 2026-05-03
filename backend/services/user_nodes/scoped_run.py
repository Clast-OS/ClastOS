from __future__ import annotations

from database.connection import get_db

from .registry import get_user_node
from .run import run_user_node
from .run_models import UserNodeRunInput, UserNodeRunResult, UserNodeScopedRunInput
from .workflow_input import build_workflow_request


def run_user_node_with_scope(node_id: str, request: UserNodeScopedRunInput) -> UserNodeRunResult:
    node = get_user_node(node_id)
    if node is None:
        raise ValueError("User node not found.")
    with get_db.locked_connection() as conn:
        payload = build_workflow_request(conn, node, request.scope, {
            "params": request.params,
            "timeout_seconds": request.timeout_seconds,
        })
    return run_user_node(node.id, UserNodeRunInput(**payload))
