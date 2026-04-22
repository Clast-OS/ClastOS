from pydantic_ai import RunContext, Tool
from pydantic_ai.exceptions import ModelRetry

from agent.deps import AgentDeps
from database.connection import get_db
from database.connection_project import get_active_project
from services.curve_metadata import get_curves_for_well

from .schemas import WellIdInput


def _conn():
    if not get_active_project().get("project_id"):
        raise ModelRetry("No active project is open.")
    return get_db.get_connection()


async def list_curves(_ctx: RunContext[AgentDeps], params: WellIdInput) -> dict:
    curves = get_curves_for_well(_conn(), params.well_id)
    return {"curves": [curve.model_dump() for curve in curves]}


async def list_measurements(_ctx: RunContext[AgentDeps]) -> dict:
    rows = _conn().execute("SELECT internal_code, pwls_name FROM measurement_pwls_map ORDER BY internal_code").fetchall()
    return {"measurements": [{"measurement": row[0], "pwls_name": row[1]} for row in rows]}


def get_curve_tools() -> list[Tool]:
    return [Tool(list_curves), Tool(list_measurements)]
