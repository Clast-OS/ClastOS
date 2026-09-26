from __future__ import annotations

from pydantic import BaseModel
from pydantic_ai import RunContext
from pydantic_ai.exceptions import ModelRetry

from agent.deps import AgentDeps
from services.inventory_briefing import build_briefing, get_briefing

from ._common import conn, tool


class BuildBriefingInput(BaseModel):
    source_id: str | None = None
    persist: bool = True


class GetBriefingInput(BaseModel):
    briefing_id: str


async def build_briefing_tool(_ctx: RunContext[AgentDeps], params: BuildBriefingInput) -> dict:
    data = params.model_dump() if hasattr(params, "model_dump") else params
    return build_briefing(conn(), source_id=data.get("source_id"), persist=data.get("persist", True))


async def get_briefing_tool(_ctx: RunContext[AgentDeps], params: GetBriefingInput) -> dict:
    data = params.model_dump() if hasattr(params, "model_dump") else params
    briefing = get_briefing(conn(), data["briefing_id"])
    if not briefing:
        raise ModelRetry("Inventory briefing was not found in the active project.")
    return briefing


def get_inventory_briefing_tools() -> list:
    return [
        tool(build_briefing_tool, name="build_inventory_briefing", kind="operator"),
        tool(get_briefing_tool, name="get_inventory_briefing"),
    ]
