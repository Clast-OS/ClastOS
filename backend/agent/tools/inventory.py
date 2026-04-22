from pydantic_ai import RunContext, Tool
from pydantic_ai.exceptions import ModelRetry

from agent.deps import AgentDeps
from database.connection import get_db
from database.connection_project import get_active_project
from database.project_service import get_wells_with_datasets

from .schemas import WellIdInput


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


def get_inventory_tools() -> list[Tool]:
    return [Tool(list_wells), Tool(list_datasets)]
