from __future__ import annotations

from workflow.defs import NodeDef, PortDef
from workflow.errors import NodeRuntimeError

PREFIX = "user_node:"
DEFAULT_SKILL = "Execute a verified user-authored Python node from the Soul registry."


def is_user_node_type(node_type: str) -> bool:
    return node_type.startswith(PREFIX)


def build_user_node_def(node_type: str) -> NodeDef:
    node_id = node_type[len(PREFIX):]

    def execute(conn, config, inputs, output_config):
        return execute_user_node(conn, node_id, config, inputs, output_config)

    return NodeDef(
        type=node_type,
        inputs=(PortDef("scope", "scope"),),
        outputs=(PortDef("result", "run_summary"),),
        default_skill=DEFAULT_SKILL,
        execute=execute,
    )


def execute_user_node(conn, node_id: str, config: dict, inputs: dict, output_config: dict) -> dict:
    # Lazy imports: services.user_nodes.run_models pulls workflow.spec, which
    # re-enters this package via workflow.manifest. Top-level imports here
    # would deadlock that cycle whenever workflow is first reached through
    # services.user_nodes instead of the other way around.
    from services.user_nodes import get_user_node, run_user_node_and_persist
    from services.user_nodes.run_models import UserNodePersistInput
    from services.user_nodes.workflow_input import build_workflow_request

    node = get_user_node(str(config.get("userNodeId") or node_id))
    if node is None:
        raise NodeRuntimeError("user_node_missing", "User node contract was not found.")
    request = UserNodePersistInput(
        **build_workflow_request(conn, node, inputs.get("scope"), config),
        output_config=output_config,
        curveName=config.get("curveName"),
        writeEnabled=config.get("writeEnabled", True),
    )
    result = run_user_node_and_persist(node.id, request, conn)
    if result.status != "done":
        raise NodeRuntimeError("user_node_failed", _message(result))
    payload = result.model_dump()
    summary = (result.outputs or {}).get("summary") if isinstance(result.outputs, dict) else None
    return {"result": payload, "summary": summary or {"persisted_outputs": result.persisted_outputs}}


def _message(result) -> str:
    if result.traceback:
        return result.traceback
    if result.validation_errors:
        return "; ".join(result.validation_errors)
    return "User node failed."
