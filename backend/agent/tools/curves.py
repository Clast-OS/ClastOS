from pydantic_ai import RunContext, Tool
from pydantic_ai.exceptions import ModelRetry

from agent.deps import AgentDeps
from database.connection import get_db
from database.connection_project import get_active_project
from services.curve_data import get_curve_data_by_id, get_well_depth_range
from services.curve_metadata import get_curves_for_well
from services.curve_service import get_auto_layout_service, get_display_defaults_service, get_pwls_status_service

from .schemas import CurveDataInput, CurveDisplayInput, WellIdInput


def _conn():
    if not get_active_project().get("project_id"):
        raise ModelRetry("No active project is open.")
    return get_db.get_connection()

def _dump(result):
    return result if isinstance(result, dict) else result.model_dump()


async def list_curves(_ctx: RunContext[AgentDeps], params: WellIdInput) -> dict:
    curves = get_curves_for_well(_conn(), params.well_id)
    return {"curves": [curve.model_dump() for curve in curves]}


async def list_measurements(_ctx: RunContext[AgentDeps]) -> dict:
    rows = _conn().execute("SELECT internal_code, pwls_name FROM measurement_pwls_map ORDER BY internal_code").fetchall()
    return {"measurements": [{"measurement": row[0], "pwls_name": row[1]} for row in rows]}

async def read_curve_data(_ctx: RunContext[AgentDeps], params: CurveDataInput) -> dict:
    with get_db.locked_connection() as _:
        return _dump(get_curve_data_by_id(_conn(), params.curve_id, params.depth_from, params.depth_to, params.max_points))


async def get_well_depth_range_tool(_ctx: RunContext[AgentDeps], params: WellIdInput) -> dict:
    with get_db.locked_connection() as _:
        return _dump(get_well_depth_range(_conn(), params.well_id))


async def get_curve_display_defaults(_ctx: RunContext[AgentDeps], params: CurveDisplayInput) -> dict:
    return get_display_defaults_service(_conn(), params.curve_name, params.existing_colors)


async def get_well_auto_layout(_ctx: RunContext[AgentDeps], params: WellIdInput) -> dict:
    return get_auto_layout_service(_conn(), params.well_id)


async def get_pwls_status(_ctx: RunContext[AgentDeps]) -> dict:
    with get_db.locked_connection() as _:
        return get_pwls_status_service(_conn())


def get_curve_tools() -> list[Tool]:
    return [
        Tool(list_curves), Tool(list_measurements), Tool(read_curve_data), Tool(get_well_depth_range_tool, name="get_well_depth_range"),
        Tool(get_curve_display_defaults), Tool(get_well_auto_layout), Tool(get_pwls_status),
    ]
