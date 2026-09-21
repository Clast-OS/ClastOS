from pydantic import BaseModel
from pydantic_ai import RunContext, Tool
from pydantic_ai.exceptions import ModelRetry

from agent.deps import AgentDeps
from database.connection import get_db
from database.connection_project import get_active_project
from database.project_service import get_wells_with_datasets
from services.project_coverage import get_project_coverage

from .schemas import WellIdInput


class WellCoverageInput(BaseModel):
    well_id: str | None = None


def _conn():
    if not get_active_project().get("project_id"):
        raise ModelRetry("No active project is open.")
    return get_db.get_connection()


async def list_wells(_ctx: RunContext[AgentDeps]) -> dict:
    return {"wells": get_wells_with_datasets(_conn())}


async def list_datasets(_ctx: RunContext[AgentDeps], params: WellIdInput) -> dict:
    wells = get_wells_with_datasets(_conn())
    for well in wells:
        if well["well_id"] == params.well_id:
            return {"datasets": well["datasets"]}
    return {"datasets": []}


async def get_coverage_matrix(_ctx: RunContext[AgentDeps], params: WellCoverageInput) -> dict:
    """Well-by-family coverage from committed rollups (presence, depth span, validity). Same source as the explorer Coverage nodes."""
    data = params.model_dump() if hasattr(params, "model_dump") else params
    well_id = data.get("well_id") if isinstance(data, dict) else getattr(data, "well_id", None)
    return get_project_coverage(_conn(), well_id)


def get_inventory_tools() -> list[Tool]:
    return [Tool(list_wells), Tool(list_datasets), Tool(get_coverage_matrix)]
