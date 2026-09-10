from __future__ import annotations

from workflow.errors import WorkflowSpecError
from workflow.manifest import get_node_def
from workflow.spec import WorkflowSpec

COMPATIBLE = {"scope": {"scope"}, "scope_list": {"scope", "scope_list"}}


def validate_spec(spec: WorkflowSpec) -> None:
    seen: set[str] = set()
    for node in spec.nodes:
        if node.id in seen:
            raise WorkflowSpecError("Workflow contains duplicate node ids.")
        seen.add(node.id)
        if get_node_def(node.type) is None:
            raise WorkflowSpecError(f"Unknown node type: {node.type}")
    for edge in spec.edges:
        source = get_node_def(_node_type(spec, edge.source_node_id))
        target = get_node_def(_node_type(spec, edge.target_node_id))
        sport = _port_type(source.outputs, edge.source_port_id)
        tport = _port_type(target.inputs, edge.target_port_id)
        valid = sport == tport or tport in COMPATIBLE.get(sport, set())
        if not valid:
            raise WorkflowSpecError(f"Incompatible ports: {sport} -> {tport}")


def _node_type(spec: WorkflowSpec, node_id: str) -> str:
    try:
        return next(node.type for node in spec.nodes if node.id == node_id)
    except StopIteration:
        raise WorkflowSpecError(f"Edge references an unknown node: {node_id}") from None


def _port_type(ports, port_id: str) -> str:
    for port in ports:
        if port.id == port_id:
            return port.type
    raise WorkflowSpecError(f"Unknown port: {port_id}")
