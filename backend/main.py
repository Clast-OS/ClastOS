import asyncio
import os
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from database.connection import get_db
from database.pwls_sync import sync_pwls_in_background
from services.db_orchestrator import get_orchestrator
from services.agent_context import agent_context_service
from services.janitor_scheduler import start_janitor
from api.registry import ROUTERS
def _background_tasks_enabled() -> bool:
    return os.getenv("CLASTOS_DISABLE_BACKGROUND_TASKS") != "1"
def startup_event() -> None:
    get_db.initialize(':memory:')
    app.state.agent_context = agent_context_service
    agent_context_service.reset()
    if not _background_tasks_enabled():
        return
    sync_pwls_in_background(get_db.get_connection())
    orchestrator = get_orchestrator()
    asyncio.create_task(orchestrator.start())
    start_janitor(orchestrator)
async def shutdown_event() -> None:
    if _background_tasks_enabled():
        await get_orchestrator().stop()
    get_db.close()
@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    startup_event()
    try:
        yield
    finally:
        await shutdown_event()
app = FastAPI(title="ClastOS Backend", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    # Local-only backend: the only legitimate browser origins are the dev
    # Vite server and the packaged Electron renderer (file:// sends `null`).
    # Never use a wildcard/regex here: auth is the OS user (auto-admin),
    # so any allowed origin gets full API access.
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173", "file://", "null"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
for _router in ROUTERS:
    app.include_router(_router)
@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok"}
