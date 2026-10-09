from __future__ import annotations

import time

from workflow.errors import NodeRuntimeError
from workflow.manifest import get_node_def
from workflow.run_record import new_run_record
from workflow.spec import WorkflowSpec
from workflow.target_scope import filter_scope_for_target
from workflow.topology import topological_order
from workflow.validation import validate_spec


def run_workflow(conn, spec: WorkflowSpec, node_id: str | None = None):
    validate_spec(spec)
    record = new_run_record(spec)
    nodes = {node.id: node for node in spec.nodes}
    results: dict[str, dict] = {}
    order = topological_order(spec)
    if node_id:
        order = _prune_order(order, spec, node_id)
    for node_id in order:
        item = next(row for row in record.nodes if row.node_id == node_id)
        node = nodes[node_id]
        item.started_at = time.time()
        item.skill_snapshot = node.skill or get_node_def(node.type).default_skill
        try:
            inputs = _inputs(spec, node, results)
            item.outputs = get_node_def(node.type).execute(conn, node.config, inputs, node.output_config.model_dump())
            results[node_id] = item.outputs
            item.status = "done"
        except Exception as exc:
            error = _error(exc)
            item.error = error
            item.status = "error"
            record.status = "error"
            break
        finally:
            item.finished_at = time.time()
            item.duration_ms = (item.finished_at - item.started_at) * 1000.0
    if record.status != "error":
        record.status = "done"
    record.finished_at = time.time()
    return record


def _prune_order(order: list[str], spec: WorkflowSpec, target_node_id: str) -> list[str]:
    upstream = {target_node_id}
    changed = True
    while changed:
        changed = False
        for edge in spec.edges:
            if edge.target_node_id in upstream and edge.source_node_id not in upstream:
                upstream.add(edge.source_node_id)
                changed = True
    return [node_id for node_id in order if node_id in upstream]


def _inputs(spec, node, results: dict[str, dict]) -> dict:
    payload: dict[str, object] = {}
    for edge in spec.edges:
        if edge.target_node_id != node.id:
            continue
        value = results[edge.source_node_id][edge.source_port_id]
        if edge.source_port_id == "scope" and edge.target_port_id == "scope":
            value = filter_scope_for_target(value, node)
        payload[edge.target_port_id] = _coerce(value, edge.source_port_id, edge.target_port_id)
    if "scope" not in payload and "model" in payload:
        inherited = _model_source_scope(spec, node, results)
        if inherited is not None:
            payload["scope"] = inherited
    return payload


def _model_source_scope(spec, node, results: dict[str, dict]) -> object | None:
    """Predict wired only to Train's model output reuses Train's resolved scope
    so predictions run on the same wells/features Train used. Accepts the
    scope from either a raw Scope port or a QC clean_scope port."""
    model_edge = next(
        (
            edge for edge in spec.edges
            if edge.target_node_id == node.id and edge.target_port_id == "model"
        ),
        None,
    )
    if model_edge is None:
        return None
    source_scope = next(
        (
            results[edge.source_node_id][edge.source_port_id]
            for edge in spec.edges
            if edge.target_node_id == model_edge.source_node_id
            and edge.target_port_id == "scope"
            and edge.source_port_id in ("scope", "clean_scope")
            and isinstance(results.get(edge.source_node_id, {}).get(edge.source_port_id), (dict, list))
        ),
        None,
    )
    return source_scope


def _coerce(value, _source_port: str, _target_port: str):
    if isinstance(value, list):
        if len(value) != 1:
            raise NodeRuntimeError("multi_well_unsupported", "Scope matched more than one well.")
        return value[0]
    return value


def _error(exc: Exception) -> dict[str, str]:
    if isinstance(exc, NodeRuntimeError):
        return {"code": exc.code, "message": exc.message}
    return {"code": type(exc).__name__, "message": str(exc)}
