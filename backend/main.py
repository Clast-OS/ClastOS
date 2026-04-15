from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from database.connection import get_db
from database.pwls_sync import sync_pwls_in_background
from api import auth, canvases, crossplot, curves, loading, projects, project_items, vault, formation_tops_compat, zones_datasets, zones_edit

app = FastAPI(title="ClastOS Backend")

# Robust CORS for Electron (supports both development and production origins)
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex='https?://.*',
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(projects.router)
app.include_router(project_items.router)
app.include_router(vault.router)
app.include_router(loading.router)
app.include_router(curves.router)
app.include_router(canvases.router)
app.include_router(crossplot.router)
app.include_router(formation_tops_compat.router)
app.include_router(zones_datasets.router)
app.include_router(zones_edit.router)

@app.on_event("startup")
def startup_event() -> None:
    # Default to an in-memory db until a project is loaded
    get_db.initialize(':memory:')
    sync_pwls_in_background(get_db.get_connection())

@app.on_event("shutdown")
def shutdown_event() -> None:
    get_db.close()

@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok"}
