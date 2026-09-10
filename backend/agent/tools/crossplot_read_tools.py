from pydantic_ai import RunContext

from agent.deps import AgentDeps
from database.connection import get_db
from services.crossplot_data import get_crossplot_data as load_crossplot_data
from services.crossplot_lookup import get_mineral_lines, resolve_curve

from ._common import conn, tool
from .schemas import CrossplotDataInput, CrossplotLinesInput, CrossplotResolveInput


async def get_crossplot_data(_ctx: RunContext[AgentDeps], params: CrossplotDataInput) -> dict:
    with get_db.locked_connection() as _:
        return load_crossplot_data(
            conn(),
            params.well_ids,
            params.x_curve,
            params.y_curve,
            params.color_curve,
            [],
            None,
            params.depth_from,
            params.depth_to,
            # Bound the LLM-facing payload: full-fidelity plots stay in the UI.
            max_points=20_000,
        )


async def resolve_crossplot_curve(_ctx: RunContext[AgentDeps], params: CrossplotResolveInput) -> dict:
    with get_db.locked_connection() as _:
        return resolve_curve(conn(), params.term, params.well_ids)


async def get_mineral_lines_tool(_ctx: RunContext[AgentDeps], params: CrossplotLinesInput) -> dict:
    with get_db.locked_connection() as _:
        return get_mineral_lines(conn(), params.x_curve, params.y_curve)


def get_crossplot_read_tools() -> list:
    return [
        tool(get_crossplot_data),
        tool(resolve_crossplot_curve),
        tool(get_mineral_lines_tool, name="get_mineral_lines"),
    ]
