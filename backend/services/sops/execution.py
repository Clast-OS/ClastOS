from __future__ import annotations

import hashlib
import json

from services.sops.planner import preview_sop_plan
from services.sops.registry import resolve_sop
from services.sops.execution_builtin import run_builtin_vshale
from services.sops.visuals import visual_specs
from services.user_nodes.persist import run_user_node_and_persist
from services.user_nodes.registry import get_user_node
from services.user_nodes.run_models import UserNodePersistInput
from services.user_nodes.workflow_input import build_workflow_request
from workflow.spec import OutputConfigSpec


def _scope_hash(preview: dict) -> str:
    keys = sorted(s["scope_key"] for step in preview.get("steps", []) for s in step.get("scopes", []))
    return hashlib.sha256(json.dumps(keys).encode()).hexdigest()[:16]


def execute_sop_plan(
    conn, command: str, write_enabled: bool = True, well_names_or_ids: list[str] | None = None
) -> dict:
    preview = preview_sop_plan(conn, command, well_names_or_ids)
    if preview.get("status") != "ready":
        return {"status": "blocked", "preview": preview, "results": []}
    approved_hash = _scope_hash(preview)
    results, persisted, errors = [], [], []
    for step in preview["steps"]:
        if step.get("kind") == "skill":
            results.append({"node_id": step["node_id"], "result": _skill_guidance(step)})
            continue
        for scope in step["scopes"]:
            try:
                result = _run_step(conn, step, scope, write_enabled)
                payload = result.model_dump() if hasattr(result, "model_dump") else result
                results.append({"node_id": step["node_id"], "scope_key": scope["scope_key"], "result": payload})
                persisted.extend(payload.get("persisted_outputs", []))
            except Exception as e:
                errors.append({"node_id": step["node_id"], "scope_key": scope["scope_key"], "error": str(e)})
    current_hash = _scope_hash(preview_sop_plan(conn, command, well_names_or_ids))
    if current_hash != approved_hash:
        return {"status": "drifted", "preview": preview, "results": results, "errors": errors}
    sop = resolve_sop(command) or {}
    return {
        "status": "done" if not errors else "partial",
        "preview": preview, "results": results,
        "persisted_outputs": persisted, "errors": errors or None,
        "visual_outputs": visual_specs(sop, persisted),
    }


def _skill_guidance(step: dict) -> dict:
    return {
        "status": "guidance",
        "skill_id": step["node_id"][len("skill:"):],
        "name": step.get("name") or "",
        "track": step.get("track") or "general",
        "skip_when": step.get("skip_when") or "",
        "needs": step.get("needs") or [],
        "next": step.get("next") or [],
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
