from pydantic_ai import RunContext, Tool
from pydantic_ai.exceptions import ModelRetry

from agent.deps import AgentDeps
from database.connection_project import get_active_project
from services.canvas_service import get_canvas_by_id, get_canvases_for_project

from .schemas import CanvasIdInput


def _project():
    if not get_active_project().get("project_id"):
        raise ModelRetry("No active project is open.")


async def list_canvases(_ctx: RunContext[AgentDeps]) -> dict:
    _project()
    return {"canvases": get_canvases_for_project()}


async def get_canvas(_ctx: RunContext[AgentDeps], params: CanvasIdInput) -> dict:
    _project()
    return get_canvas_by_id(params.canvas_id)


def get_canvas_tools() -> list[Tool]:
    return [Tool(list_canvases), Tool(get_canvas)]
