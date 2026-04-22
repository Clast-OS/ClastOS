from pydantic_ai import RunContext, Tool
from pydantic_ai.exceptions import ModelRetry

from agent.deps import AgentDeps
from database.connection import get_db
from database.connection_project import get_active_project
from services.measurement_resolver import resolve_columns

from .schemas import BrowsePwlsInput, ResolveColumnsInput


def _conn():
    if not get_active_project().get("project_id"):
        raise ModelRetry("No active project is open.")
    return get_db.get_connection()


async def resolve_columns_tool(_ctx: RunContext[AgentDeps], params: ResolveColumnsInput) -> dict:
    return {"mapping": resolve_columns(_conn(), params.columns, dataset_type=params.dataset_type)}


async def browse_pwls(_ctx: RunContext[AgentDeps], params: BrowsePwlsInput) -> dict:
    sql = "SELECT property_id, property_name, parent_name FROM pwls_properties WHERE parent_name IS NULL ORDER BY property_name"
    args = []
    if params.parent_id:
        sql = "SELECT property_id, property_name, parent_name FROM pwls_properties WHERE parent_name = ? ORDER BY property_name"
        args = [params.parent_id]
    rows = _conn().execute(sql, args).fetchall()
    return {"items": [{"id": row[0], "name": row[1], "parent_id": row[2]} for row in rows]}


def get_catalog_tools() -> list[Tool]:
    return [Tool(resolve_columns_tool, name="resolve_columns"), Tool(browse_pwls)]
