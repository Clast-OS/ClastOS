from pydantic_ai import RunContext, Tool
from pydantic_ai.exceptions import ModelRetry

from agent.deps import AgentDeps
from database.auth_service import get_or_create_user
from database.connection import get_db
from database.connection_project import get_active_project
from database.project_entities import get_current_user


def _conn():
    if not get_active_project().get("project_id"):
        raise ModelRetry("No active project is open.")
    return get_db.get_connection()


async def get_app_context(_ctx: RunContext[AgentDeps]) -> dict:
    return {"project": get_active_project(), "user": get_or_create_user(_conn())}


async def get_current_user_tool(_ctx: RunContext[AgentDeps]) -> dict:
    user = get_current_user(_conn()) or ("SYSTEM", "SYSTEM")
    return {"user_id": user[0], "username": user[1]}


async def get_project_inventory(_ctx: RunContext[AgentDeps]) -> dict:
    conn = _conn()
    count = lambda sql: int((conn.execute(sql).fetchone() or [0])[0] or 0)
    return {
        "wells": count("SELECT COUNT(*) FROM wells"),
        "datasets": count("SELECT COUNT(*) FROM datasets"),
        "curves": count("SELECT COUNT(*) FROM curves"),
        "curves_with_measurement": count("SELECT COUNT(*) FROM curves WHERE measurement IS NOT NULL"),
        "zone_datasets": count("SELECT COUNT(*) FROM zone_datasets"),
    }


def get_project_tools() -> list[Tool]:
    return [Tool(get_app_context), Tool(get_current_user_tool, name="get_current_user"), Tool(get_project_inventory)]
