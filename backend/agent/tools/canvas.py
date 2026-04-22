from pydantic_ai import RunContext

from agent.deps import AgentDeps
from services.canvas_service import create_canvas_record, delete_canvas_record, get_canvas_by_id, get_canvases_for_project, update_canvas_record

from ._common import active_project, audit, conn, tool
from .schemas import CanvasIdInput, CanvasInput


async def list_canvases(_ctx: RunContext[AgentDeps]) -> dict:
    active_project()
    return {"canvases": get_canvases_for_project()}


async def get_canvas(_ctx: RunContext[AgentDeps], params: CanvasIdInput) -> dict:
    active_project()
    return get_canvas_by_id(params.canvas_id)


async def create_canvas(_ctx: RunContext[AgentDeps], params: CanvasInput) -> dict:
    result = create_canvas_record(params.canvas_id, params.name, params.canvas_json)
    audit(conn(), "create", "canvas", params.canvas_id, params.name, f"Agent created canvas '{params.name}'")
    return result


async def update_canvas(_ctx: RunContext[AgentDeps], params: CanvasInput) -> dict:
    result = update_canvas_record(params.canvas_id, params.name, params.canvas_json)
    audit(conn(), "update", "canvas", params.canvas_id, params.name, f"Agent updated canvas '{params.name}'")
    return result


async def delete_canvas(_ctx: RunContext[AgentDeps], params: CanvasIdInput) -> dict:
    delete_canvas_record(params.canvas_id)
    audit(conn(), "delete", "canvas", params.canvas_id, "", f"Agent deleted canvas {params.canvas_id}")
    return {"status": "success", "canvas_id": params.canvas_id}


def get_canvas_tools() -> list:
    return [
        tool(list_canvases), tool(get_canvas), tool(create_canvas, kind="write", requires_approval=True),
        tool(update_canvas, kind="write", requires_approval=True), tool(delete_canvas, kind="destructive", requires_approval=True),
    ]
