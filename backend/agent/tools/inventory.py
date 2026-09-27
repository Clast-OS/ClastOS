from pydantic import BaseModel
from pydantic_ai import RunContext, Tool
from pydantic_ai.exceptions import ModelRetry

from agent.deps import AgentDeps
from database.connection import get_db
from database.connection_project import get_active_project
from ontology.views import inventory_wells
from services.project_coverage import get_project_coverage

from .schemas import WellIdInput


class WellCoverageInput(BaseModel):
    well_id: str | None = None


def _conn():
    if not get_active_project().get("project_id"):
        raise ModelRetry("No active project is open.")
    return get_db.get_connection()


def _project_id() -> str:
    return str(get_active_project().get("project_id"))


async def list_wells(_ctx: RunContext[AgentDeps]) -> dict:
    """Nested well tree for the active project, built by the ontology view."""
    return {"wells": inventory_wells(_conn(), _project_id())}


async def list_datasets(_ctx: RunContext[AgentDeps], params: WellIdInput) -> dict:
    """Datasets for one well out of the ontology-built well tree."""
    for well in inventory_wells(_conn(), _project_id()):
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
