import json

from pydantic_ai import RunContext

from agent.deps import AgentDeps
from database.connection import get_db
from workflow import get_manifest, run_store, run_workflow
from workflow.spec import WorkflowSpec

from ._common import active_project, audit, conn, tool
from .schemas import RunIdInput, ScopeRequirementInput, ScopeSelectionInput, WorkflowSpecInput


def _workflow_spec(raw) -> WorkflowSpec:
    while isinstance(raw, str):
        raw = json.loads(raw)
    spec = WorkflowSpec.model_validate(raw)
    return spec


def _scope_requirement(params: ScopeRequirementInput) -> tuple[dict[str, str] | None, bool]:
    axis, value, inferred = params.axis, params.value, False
    if axis is None and value is None:
        axis, value, inferred = "measurement", "gamma_ray", True
    if not axis or not value:
        return None, inferred
    return {"axis": axis, "value": value}, inferred


async def scope_oracle(_ctx: RunContext[AgentDeps], params: ScopeRequirementInput) -> dict:
    from services.scope_oracle import build_universe
    requirement, inferred = _scope_requirement(params)
    if requirement is None:
        return {"status": "error", "message": "scope_oracle requires both 'axis' and 'value'", "expected": {"axis": "measurement|mnemonic", "value": "gamma_ray or GR"}, "tool": "scope_oracle"}
    universe = build_universe(conn(), active_project().get("project_id", ""), requirement)
    well_ids = [w["well_id"] for w in universe.get("wells", []) if w.get("satisfies_requirement")]
    curve_names = [g["curve_name"] for g in universe.get("curve_groups", []) if g.get("satisfies_requirement")]
    universe["scope_node_config"] = None if not (well_ids and curve_names) else {"selection": {"well_ids": well_ids, "curve_name_filter": curve_names, "interval": {"mode": "full_dataset"}}, "requirement": requirement}
    if inferred:
        universe["requirement_inferred"] = True
    return universe


async def get_workflow_manifest(_ctx: RunContext[AgentDeps]) -> dict:
    return {"nodes": get_manifest()}


async def get_workflow_run(_ctx: RunContext[AgentDeps], params: RunIdInput) -> dict:
    record = run_store.get(params.run_id)
    return {"run": None, "found": False} if record is None else {"run": record.model_dump(mode="json"), "found": True}


async def set_scope_selection(_ctx: RunContext[AgentDeps], params: ScopeSelectionInput) -> dict:
    return {"status": "stored", "selection": params.selection, "requirement": params.requirement}


async def get_scope_output(_ctx: RunContext[AgentDeps], params: RunIdInput) -> dict:
    record = run_store.get(params.run_id)
    if record is None:
        return {"found": False, "scope": None}
    scope_node = next((node for node in record.nodes if node.type == "scope"), None)
    return {"found": True, "scope": None, "message": "No scope node in this run"} if scope_node is None else {"found": True, "scope": scope_node.outputs}


async def preview_workflow(_ctx: RunContext[AgentDeps], params: WorkflowSpecInput) -> dict:
    spec = _workflow_spec(params.spec)
    for node in spec.nodes:
        node.config.pop("writeEnabled", None)
    with get_db.locked_connection() as _:
        return run_store.put(run_workflow(conn(), spec)).model_dump(mode="json")


async def commit_workflow(_ctx: RunContext[AgentDeps], params: WorkflowSpecInput) -> dict:
    with get_db.locked_connection() as _:
        record = run_store.put(run_workflow(conn(), _workflow_spec(params.spec)))
    audit(conn(), "agent_workflow", "workflow", record.run_id, "agent_workflow", f"Agent committed workflow run {record.run_id}")
    return record.model_dump(mode="json")


def get_workflow_tools() -> list:
    return [
        tool(scope_oracle), tool(get_workflow_manifest), tool(get_workflow_run), tool(set_scope_selection),
        tool(get_scope_output), tool(preview_workflow), tool(commit_workflow, kind="write", requires_approval=True),
    ]
