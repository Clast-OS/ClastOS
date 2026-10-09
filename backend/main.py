import logging
import asyncio
import os

# Serialize OpenMP before any numerical library initializes its thread pool.
# XGBoost/CatBoost/LightGBM each bundle their own libomp, and torch brings
# another: mixing them in one process (e.g. Benchmark fitting xgboost then a
# torch model) deadlocks inside the autograd engine. There is no middle
# ground: the hang reproduces at OMP_NUM_THREADS=4, only 1 is safe.
# This costs nothing at log-data sizes — measured on 50k x 6:
# HistGradientBoosting 1.5-1.9s -> 0.3s (oversubscription was hurting it),
# ExtraTrees (joblib processes) unchanged at ~2s. Do not "optimize" this away.
os.environ.setdefault("OMP_NUM_THREADS", "1")
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

logger = logging.getLogger(__name__)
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
    app.state.background_tasks = []
    if not _background_tasks_enabled():
        return
    sync_pwls_in_background(get_db.get_connection())
    orchestrator = get_orchestrator()
    orchestrator_task = asyncio.create_task(orchestrator.start())
    orchestrator_task.add_done_callback(_log_task_end)
    app.state.background_tasks.append(orchestrator_task)
    app.state.background_tasks.append(start_janitor(orchestrator))
async def shutdown_event() -> None:
    for task in getattr(app.state, "background_tasks", []):
        task.cancel()
    for task in getattr(app.state, "background_tasks", []):
        try:
            await task
        except (asyncio.CancelledError, Exception):
            pass
    app.state.background_tasks = []
    if _background_tasks_enabled():
        await get_orchestrator().stop()
    get_db.close()


def _log_task_end(task: asyncio.Task) -> None:
    try:
        task.result()
    except asyncio.CancelledError:
        pass
    except Exception as exc:
        logger.error("Background task ended with error: %s", exc)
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
