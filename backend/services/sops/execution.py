from __future__ import annotations

from services.sops.planner import preview_sop_plan
from services.sops.registry import resolve_sop
from services.sops.execution_builtin import run_builtin_vshale
from services.sops.visuals import visual_specs
from services.user_nodes.persist import run_user_node_and_persist
from services.user_nodes.registry import get_user_node
from services.user_nodes.run_models import UserNodePersistInput
from services.user_nodes.workflow_input import build_workflow_request
from workflow.spec import OutputConfigSpec


def execute_sop_plan(
    conn, command: str, write_enabled: bool = True, well_names_or_ids: list[str] | None = None
) -> dict:
    preview = preview_sop_plan(conn, command, well_names_or_ids)
    if preview.get("status") != "ready":
        return {"status": "blocked", "preview": preview, "results": []}
    results, persisted = [], []
    for step in preview["steps"]:
        for scope in step["scopes"]:
            result = _run_step(conn, step, scope, write_enabled)
            payload = result.model_dump() if hasattr(result, "model_dump") else result
            results.append({"node_id": step["node_id"], "scope_key": scope["scope_key"], "result": payload})
            persisted.extend(payload.get("persisted_outputs", []))
    sop = resolve_sop(command) or {}
    return {
        "status": "done",
        "preview": preview,
        "results": results,
        "persisted_outputs": persisted,
        "visual_outputs": visual_specs(sop, persisted),
    }


def _run_step(conn, step: dict, scope: dict, write_enabled: bool):
    if step.get("kind") == "built_in" and step["node_id"] == "built_in:vshale":
        return run_builtin_vshale(conn, scope, step.get("params") or {}, write_enabled)
    node = get_user_node(step["node_id"])
    payload = build_workflow_request(conn, node, {"resolved": scope["resolved"]}, {
        "params": step.get("params") or {},
    })
    request = UserNodePersistInput(
        **payload,
        write_enabled=write_enabled,
        output_config=OutputConfigSpec(target="parent", on_conflict="overwrite"),
    )
    return run_user_node_and_persist(step["node_id"], request, conn)
