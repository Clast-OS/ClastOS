from pydantic_ai import RunContext

from agent.deps import AgentDeps
from database.auth_service import get_or_create_user
from database.connection import get_db
from database.connection_project import clear_active_project, set_active_project
from database.project_entities import get_project_id_and_name
from database.project_metadata import discover_projects, get_project_metadata, open_project as db_open_project
from database.connection_project import get_active_project

from ._common import active_project, audit, conn, tool, user
from .schemas import PathInput, ProjectPathInput


async def get_app_context(_ctx: RunContext[AgentDeps]) -> dict:
    return {"project": get_active_project(), "user": get_or_create_user(conn())}


async def get_current_user_tool(_ctx: RunContext[AgentDeps]) -> dict:
    uid, username = user(conn())
    return {"user_id": uid, "username": username}


async def get_project_inventory(_ctx: RunContext[AgentDeps]) -> dict:
    connection = conn()
    count = lambda sql: int((connection.execute(sql).fetchone() or [0])[0] or 0)
    return {
        "wells": count("SELECT COUNT(*) FROM wells"),
        "datasets": count("SELECT COUNT(*) FROM datasets"),
        "curves": count("SELECT COUNT(*) FROM curves"),
        "curves_with_measurement": count("SELECT COUNT(*) FROM curves WHERE measurement IS NOT NULL"),
        "zone_datasets": count("SELECT COUNT(*) FROM zone_datasets"),
    }


async def list_projects(_ctx: RunContext[AgentDeps], params: PathInput) -> dict:
    return {"projects": discover_projects(params.path)}


async def read_project_metadata(_ctx: RunContext[AgentDeps], params: PathInput) -> dict:
    return {"metadata": get_project_metadata(params.path)}


async def open_project(_ctx: RunContext[AgentDeps], params: ProjectPathInput) -> dict:
    meta = db_open_project(params.project_path)
    project = get_project_id_and_name(get_db.get_connection())
    if project:
        set_active_project(project[0], params.project_path, project[1])
        audit(get_db.get_connection(), "open", "project", params.project_path, params.project_path, f"Agent opened project: {params.project_path}")
    return {"status": "success", "project": meta}


async def close_project(_ctx: RunContext[AgentDeps]) -> dict:
    get_db.close()
    clear_active_project()
    get_db.initialize(":memory:")
    return {"status": "success"}


def get_project_tools() -> list:
    return [
        tool(get_app_context), tool(get_current_user_tool, name="get_current_user"), tool(get_project_inventory),
        tool(list_projects), tool(read_project_metadata), tool(open_project, kind="write", requires_approval=True),
        tool(close_project, kind="write", requires_approval=True),
    ]
