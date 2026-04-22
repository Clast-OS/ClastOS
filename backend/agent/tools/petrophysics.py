from typing import Any

from pydantic_ai import RunContext
from pydantic_ai.exceptions import ModelRetry

from agent.deps import AgentDeps
from services.petrophysics_operator import calculate_vshale

from ._common import tool
from .schemas import VshaleOperatorInput


async def calculate_vshale_tool(ctx: RunContext[AgentDeps], params: VshaleOperatorInput) -> dict[str, Any]:
    """Calculate Vshale for one or more wells."""
    if not ctx.deps.project_id:
        raise ModelRetry("No active project is open.")
    try:
        summary = calculate_vshale(ctx.deps.project_id, params.model_dump())
    except ValueError as exc:
        raise ModelRetry(str(exc)) from exc
    return summary.model_dump(mode="json")


def get_petrophysics_tools() -> list:
    return [tool(calculate_vshale_tool, name="calculate_vshale", kind="operator")]
