from __future__ import annotations

from pydantic import BaseModel, Field
from pydantic_ai import RunContext
from pydantic_ai.exceptions import ModelRetry

from agent.deps import AgentDeps
from database.connection import get_db
from services.sops import execute_sop_plan, list_sops, preview_sop_plan, resolve_sop
from services.user_nodes.capabilities import list_capabilities, search_capabilities

from ._common import tool
from .sop_target_inference import infer_sop_targets


class CapabilitySearchInput(BaseModel):
    intent: str | None = None
    method: str | None = None
    measurement: str | None = None
    output_measurement: str | None = None


class SopCommandInput(BaseModel):
    command: str
    well_names_or_ids: list[str] | None = Field(
        None, description="Specific target well names or UUIDs. Use ['all'] only for project-wide SOP runs."
    )


class SopExecuteInput(SopCommandInput):
    write_enabled: bool = True


async def list_user_node_capabilities(_ctx: RunContext[AgentDeps]) -> dict:
    """List active valid user-node capabilities discoverable in the active project."""
    return {"capabilities": list_capabilities()}


async def search_user_node_capabilities(_ctx: RunContext[AgentDeps], params: CapabilitySearchInput) -> dict:
    """Search user-node capabilities by intent, method, or measurement."""
    return {"capabilities": search_capabilities(params.model_dump())}


async def list_sops_tool(_ctx: RunContext[AgentDeps]) -> dict:
    """List project SOP definitions from the active project's UserSOPs folder."""
    return {"sops": list_sops()}


async def resolve_sop_tool(_ctx: RunContext[AgentDeps], params: SopCommandInput) -> dict:
    """Resolve a slash SOP command or alias, such as /VShale_for_CRAIGS."""
    sop = resolve_sop(params.command)
    if sop is None:
        raise ModelRetry("SOP was not found.")
    return {"sop": sop}


async def preview_sop_plan_tool(_ctx: RunContext[AgentDeps], params: SopCommandInput) -> dict:
    """Preview an SOP execution plan without running or writing outputs."""
    with get_db.locked_connection() as conn:
        targets = (params.get("well_names_or_ids") if isinstance(params, dict) else params.well_names_or_ids) or infer_sop_targets(conn, _ctx.deps.thread_id)
        return preview_sop_plan(conn, params["command"] if isinstance(params, dict) else params.command, targets)


async def execute_sop_plan_tool(_ctx: RunContext[AgentDeps], params: SopExecuteInput) -> dict:
    """Execute a previously previewed SOP plan and persist declared outputs."""
    with get_db.locked_connection() as conn:
        targets = (params.get("well_names_or_ids") if isinstance(params, dict) else params.well_names_or_ids) or infer_sop_targets(conn, _ctx.deps.thread_id)
        return execute_sop_plan(conn, params["command"] if isinstance(params, dict) else params.command, params.get("write_enabled", True) if isinstance(params, dict) else params.write_enabled, targets)


def get_sop_tools() -> list:
    return [
        tool(list_user_node_capabilities),
        tool(search_user_node_capabilities),
        tool(list_sops_tool, name="list_sops"),
        tool(resolve_sop_tool, name="resolve_sop"),
        tool(preview_sop_plan_tool, name="preview_sop_plan"),
        tool(execute_sop_plan_tool, name="execute_sop_plan", kind="operator", requires_approval=True),
    ]
