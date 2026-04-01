from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from database.project_service import (
    initialize_project_folder, update_project_settings, open_project,
    get_project_metadata, get_wells_with_datasets, discover_projects,
    get_project_id_and_name,
)
from database.pwls_sync import sync_pwls_in_background
from database.connection import get_db, set_active_project
from typing import Dict, Any

router = APIRouter(prefix="/projects", tags=["projects"])


class ProjectCreateRequest(BaseModel):
    name: str
    location: str
    coordinate_system: str
    unit_system: str
    user_id: str


class ProjectSettingsUpdateRequest(BaseModel):
    project_id: str
    user_id: str
    coordinate_system: str


class ProjectOpenRequest(BaseModel):
    project_path: str


@router.post("/create")
async def create_project(req: ProjectCreateRequest) -> Dict[str, Any]:
    try:
        project_id = initialize_project_folder(req.location, req.name, req.coordinate_system, req.unit_system, req.user_id)
        return {"project_id": project_id, "status": "success"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.patch("/settings")
async def update_settings(req: ProjectSettingsUpdateRequest) -> Dict[str, Any]:
    try:
        if not update_project_settings(req.project_id, req.user_id, req.coordinate_system):
            raise HTTPException(status_code=404, detail="Project not found")
        return {"status": "success"}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/discover")
async def discover(path: str) -> list[Dict[str, Any]]:
    try:
        return discover_projects(path)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/open")
async def open_proj(req: ProjectOpenRequest) -> Dict[str, Any]:
    try:
        meta = open_project(req.project_path)
        conn = get_db.get_connection()
        project = get_project_id_and_name(conn)
        if project:
            set_active_project(project[0], req.project_path, project[1])
            meta["project_id"] = project[0]
            sync_pwls_in_background(conn)
        return {"status": "success", "project": meta}
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Project not found")
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/close")
async def close_proj() -> Dict[str, Any]:
    get_db.close()
    get_db.initialize(':memory:')
    return {"status": "success"}


@router.get("/metadata")
async def get_meta(path: str) -> Dict[str, Any]:
    try:
        return get_project_metadata(path)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/wells")
async def get_wells() -> Dict[str, Any]:
    try:
        return {"status": "success", "wells": get_wells_with_datasets(get_db.get_connection())}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
