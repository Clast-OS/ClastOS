from __future__ import annotations

from services.skills import get_skill
from services.sops.builtins import builtin_capability
from services.sops.params import endpoint_params, policy_for_node
from services.sops.registry import resolve_sop
from services.sops.scope_build import build_scopes
from services.sops.targets import resolve_well_ids
from services.sops.visuals import visual_specs
from services.sops.zones import zones_by_name
from services.user_nodes.capabilities import list_capabilities


def preview_sop_plan(conn, command: str, well_names_or_ids: list[str] | None = None) -> dict:
    sop = resolve_sop(command)
    if sop is None:
        return {"status": "not_found", "blockers": [f"SOP {command!r} was not found."]}
    capabilities = {item["node_type"]: item for item in list_capabilities()}
    capabilities.update({item["node_id"]: item for item in list_capabilities()})
    selected_wells, blockers = resolve_well_ids(conn, well_names_or_ids)
    zones = zones_by_name(conn, _zone_dataset(sop))
    blockers, steps = [*blockers, *_zone_blockers(sop, zones)], []
    for node_ref in sop.get("allowed_nodes", []):
        step, errors = _step(conn, node_ref, capabilities, selected_wells, zones, sop)
        blockers.extend(errors)
        if step:
            steps.append(step)
    for skill_ref in sop.get("allowed_skills", []):
        step, errors = _skill_step(skill_ref, sop)
        blockers.extend(errors)
        if step:
            steps.append(step)
    status = "blocked" if blockers else "ready"
    return {
        "status": status,
        "sop": _public_sop(sop),
        "steps": steps,
        "blockers": blockers,
        "visual_outputs": visual_specs(sop),
    }


def _step(conn, node_ref: str, capabilities: dict, wells: list[str], zones: dict, sop: dict):
    if str(node_ref).startswith("built_in:"):
        capability = builtin_capability(node_ref)
        kind = "built_in"
    else:
        capability = capabilities.get(node_ref)
        kind = "user_node"
    if capability is None:
        return None, [f"Allowed node {node_ref!r} is not active and valid."]
    scopes, blockers, warnings = build_scopes(conn, capability, wells, zones)
    return {
        "node_ref": node_ref,
        "node_id": capability["node_id"],
        "name": capability["name"],
        "kind": kind,
        "permission": capability["permission"],
        "params": endpoint_params(capability, policy_for_node(sop, node_ref, capability["node_id"])),
        "scopes": scopes,
        "warnings": warnings,
        "outputs": capability["outputs"],
    }, blockers


def _skill_step(skill_ref: str, sop: dict):
    skill = get_skill(skill_ref)
    if skill is None:
        return None, [f"Allowed skill {skill_ref!r} was not found."]
    ordered = [str(item) for item in (sop.get("allowed_skills") or [])]
    errors = []
    for need in skill.get("needs", []):
        if need not in ordered:
            errors.append(f"SOP lists {skill['id']!r} which needs {need!r} not in this SOP.")
        elif ordered.index(need) > ordered.index(skill["id"]):
            errors.append(f"SOP lists {need!r} after {skill['id']!r}; needs must come first.")
    if errors:
        return None, errors
    return {
        "node_ref": f"skill:{skill['id']}",
        "node_id": f"skill:{skill['id']}",
        "name": skill["name"],
        "kind": "skill",
        "track": skill.get("track") or "general",
        "skip_when": skill.get("skip_when") or "",
        "needs": list(skill.get("needs", [])),
        "uses_tools": list(skill.get("uses_tools", [])),
        "next": list(skill.get("next", [])),
        "scopes": [],
        "warnings": [],
        "outputs": [],
    }, []


def _zone_dataset(sop: dict) -> str | None:
    policy = sop.get("scope_policy") or {}
    return policy.get("zone_dataset") or policy.get("zone_dataset_name")


def _zone_blockers(sop: dict, zones: dict) -> list[str]:
    zone_name = _zone_dataset(sop)
    return [f"Zone dataset {zone_name!r} was not found."] if zone_name and not zones else []


def _public_sop(sop: dict) -> dict:
    return {key: sop.get(key) for key in ("id", "aliases", "intent", "path")}
