from pydantic_ai import RunContext, Tool
from pydantic_ai.exceptions import ModelRetry

from agent.deps import AgentDeps
from database.connection import get_db
from database.connection_project import get_active_project
from services.zones import get_dataset, get_journal, list_datasets

from .schemas import DatasetIdInput, JournalInput, WellIdInput


def _conn():
    if not get_active_project().get("project_id"):
        raise ModelRetry("No active project is open.")
    return get_db.get_connection()


async def list_zone_datasets(_ctx: RunContext[AgentDeps], params: WellIdInput) -> dict:
    return {"zone_datasets": list_datasets(_conn(), params.well_id)}


async def get_zone_dataset(_ctx: RunContext[AgentDeps], params: DatasetIdInput) -> dict:
    return get_dataset(_conn(), params.dataset_id)


async def get_zone_journal(_ctx: RunContext[AgentDeps], params: JournalInput) -> dict:
    return {"journal": get_journal(_conn(), params.dataset_id, params.limit, params.offset)}


def get_zone_tools() -> list[Tool]:
    return [Tool(list_zone_datasets), Tool(get_zone_dataset), Tool(get_zone_journal)]
