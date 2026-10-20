from api.errors import project_database_error, server_error
from fastapi import APIRouter, HTTPException
import logging
from database.project_service import (
    initialize_project_folder, update_project_settings, open_project,
    get_project_metadata, discover_projects,
    get_project_id_and_name,
)
from database.connection import get_db
from database.connection_project import clear_active_project, set_active_project
from ontology.views import inventory_wells
from services.workflow_library import list_saved_workflows
from services.coverage_backfill import backfill_in_background
from services.julia_decision import julia_status, prewarm_julia_gate
from services.project_coverage import invalidate_coverage_intervals
from typing import Dict, Any
from .projects_models import (
    ProjectCreateRequest, ProjectSettingsUpdateRequest, ProjectOpenRequest,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/projects", tags=["projects"])


@router.post("/create")
async def create_project(req: ProjectCreateRequest) -> Dict[str, Any]:
    try:
        pid = initialize_project_folder(
            req.location, req.name, req.coordinate_system, req.unit_system, req.user_id)
        return {"project_id": pid, "status": "success"}
    except Exception as e:
        raise server_error(e) from e


@router.patch("/settings")
async def update_settings(req: ProjectSettingsUpdateRequest) -> Dict[str, Any]:
    try:
        if not update_project_settings(req.project_id, req.user_id, req.coordinate_system):
            raise HTTPException(status_code=404, detail="Project not found")
        return {"status": "success"}
    except HTTPException:
        raise
    except Exception as e:
        raise server_error(e) from e


@router.get("/discover")
async def discover(path: str) -> list[Dict[str, Any]]:
    return discover_projects(path)


@router.post("/open")
async def open_proj(req: ProjectOpenRequest) -> Dict[str, Any]:
    try:
        meta = open_project(req.project_path, force=req.force_open)
        invalidate_coverage_intervals()
        conn = get_db.get_connection()
        project = get_project_id_and_name(conn)
        if project:
            set_active_project(project[0], req.project_path, project[1])
            backfill_in_background()
            gate = julia_status()
            if prewarm_julia_gate():
                logger.info("Julia gate prewarming from %s", gate.get("model_path"))
            elif gate.get("enabled"):
                logger.info("Julia gate enabled but %s", gate.get("reason"))
            else:
                logger.debug("Julia gate off: %s", gate.get("reason"))
            meta["project_id"] = project[0]
        return {"status": "success", "project": meta}
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Project not found")
    except Exception as e:
        raise project_database_error(e) from e


@router.post("/close")
async def close_proj() -> Dict[str, Any]:
    get_db.close()
    clear_active_project()
    get_db.initialize(':memory:')
    return {"status": "success"}


@router.get("/metadata")
async def get_meta(path: str) -> Dict[str, Any]:
    try:
        return get_project_metadata(path)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Project not found")
    except Exception as e:
        raise project_database_error(e) from e


@router.get("/wells")
async def get_wells() -> Dict[str, Any]:
    with get_db.locked_connection() as conn:
        project = get_project_id_and_name(conn)
        return {
            "status": "success",
            "project_id": project[0] if project else None,
            "wells": inventory_wells(conn, project[0]) if project else [],
            "workflows": list_saved_workflows() if project else [],
        }
