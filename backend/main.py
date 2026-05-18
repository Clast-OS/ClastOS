import asyncio
import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from database.connection import get_db
from database.pwls_sync import sync_pwls_in_background
from services.db_orchestrator import get_orchestrator
from services.agent_context import agent_context_service
from services.janitor_scheduler import start_janitor
from api import (
    agent, agent_commands, agent_context, auth, canvases, crossplot, curves, events,
    formation_tops_compat, import_commit as import_commit_api,
    inventory as inventory_api, loading, project_items, project_trash,
    projects, scope as scope_api, user_nodes, vault,
    workflow_runner, workflow_scope_oracle, zones_datasets, zones_edit,
)

app = FastAPI(title="ClastOS Backend")

app.add_middleware(
    CORSMiddleware,
    allow_origin_regex='https?://.*',
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(agent.router)
app.include_router(agent_commands.router)
app.include_router(agent_context.router)
app.include_router(projects.router)
app.include_router(project_items.router)
app.include_router(project_trash.router)
app.include_router(vault.router)
app.include_router(loading.router)
app.include_router(curves.router)
app.include_router(canvases.router)
app.include_router(crossplot.router)
app.include_router(formation_tops_compat.router)
app.include_router(scope_api.router)
app.include_router(user_nodes.router)
app.include_router(workflow_scope_oracle.router)
app.include_router(workflow_runner.router)
app.include_router(inventory_api.router)
app.include_router(import_commit_api.router)
app.include_router(zones_datasets.router)
app.include_router(zones_edit.router)
app.include_router(events.router)


def _background_tasks_enabled() -> bool:
    return os.getenv("CLASTOS_DISABLE_BACKGROUND_TASKS") != "1"


@app.on_event("startup")
def startup_event() -> None:
    get_db.initialize(':memory:')
    app.state.agent_context = agent_context_service
    agent_context_service.reset()
    if _background_tasks_enabled():
        sync_pwls_in_background(get_db.get_connection())
        orchestrator = get_orchestrator()
        asyncio.create_task(orchestrator.start())
        start_janitor(orchestrator)


@app.on_event("shutdown")
async def shutdown_event() -> None:
    if _background_tasks_enabled():
        orchestrator = get_orchestrator()
        await orchestrator.stop()
    get_db.close()


@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok"}
