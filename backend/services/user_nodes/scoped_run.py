from __future__ import annotations

from database.connection import get_db

from .persist import run_user_node_and_persist
from .registry import get_user_node
from .run import run_user_node
from .run_models import (
    UserNodePersistInput,
    UserNodeRunInput,
    UserNodeRunResult,
    UserNodeScopedPersistInput,
    UserNodeScopedRunInput,
)
from .workflow_input import build_workflow_request


def run_user_node_with_scope(node_id: str, request: UserNodeScopedRunInput) -> UserNodeRunResult:
    return run_user_node(node_id, UserNodeRunInput(**_workflow_payload(node_id, request)))


def run_user_node_with_scope_and_persist(
    node_id: str,
    request: UserNodeScopedPersistInput,
) -> UserNodeRunResult:
    node = get_user_node(node_id)
    if node is None:
        raise ValueError("User node not found.")
    with get_db.locked_connection() as conn:
        payload = build_workflow_request(conn, node, request.scope, {
            "params": request.params,
            "timeout_seconds": request.timeout_seconds,
        })
        return run_user_node_and_persist(
            node_id,
            UserNodePersistInput(
                **payload,
                output_config=request.output_config,
                curve_name=request.curve_name,
                write_enabled=request.write_enabled,
            ),
            conn,
        )


def _workflow_payload(node_id: str, request: UserNodeScopedRunInput) -> dict:
    node = get_user_node(node_id)
    if node is None:
        raise ValueError("User node not found.")
    with get_db.locked_connection() as conn:
        return build_workflow_request(conn, node, request.scope, {
            "params": request.params,
            "timeout_seconds": request.timeout_seconds,
        })
