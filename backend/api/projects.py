from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from database.project_service import (
    initialize_project_folder, update_project_settings, open_project,
    get_project_metadata, get_wells_with_datasets, soft_delete_well,
    hard_delete_dataset, hard_delete_curve, delete_text_curve_row,
    get_text_curve_rows, get_current_user, get_project_id_and_name,
)
from database.pwls_sync import sync_pwls_in_background
from database.connection import get_db, set_active_project
from database.audit import log_action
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
        project_id = initialize_project_folder(
            req.location, req.name, req.coordinate_system, req.unit_system, req.user_id
        )
        return {"project_id": project_id, "status": "success"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.patch("/settings")
async def update_settings(req: ProjectSettingsUpdateRequest) -> Dict[str, Any]:
    try:
        success = update_project_settings(req.project_id, req.user_id, req.coordinate_system)
        if not success:
            raise HTTPException(status_code=404, detail="Project not found")
        return {"status": "success"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/discover")
async def discover(path: str) -> list[Dict[str, Any]]:
    try:
        from database.project_service import discover_projects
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
        conn = get_db.get_connection()
        return {"status": "success", "wells": get_wells_with_datasets(conn)}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/admin/cleanup-empty-curves")
async def admin_cleanup_empty_curves() -> Dict[str, Any]:
    try:
        from database.project_service import cleanup_empty_datasets
        cleanup_empty_datasets(get_db.get_connection())
        return {"status": "success"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.delete("/wells/{well_id}")
async def delete_well(well_id: str) -> Dict[str, Any]:
    try:
        conn = get_db.get_connection()
        name = soft_delete_well(conn, well_id)
        user = get_current_user(conn)
        log_action(conn, user_id=user[0], username=user[1], action_type="delete",
                   object_type="well", object_id=well_id, object_name=name,
                   description=f"Soft-deleted well: {name}")
        return {"status": "success", "well_id": well_id}
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Well not found")
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.delete("/datasets/{dataset_id}")
async def delete_dataset(dataset_id: str) -> Dict[str, Any]:
    try:
        conn = get_db.get_connection()
        name = hard_delete_dataset(conn, dataset_id)
        user = get_current_user(conn)
        log_action(conn, user_id=user[0], username=user[1], action_type="delete",
                   object_type="dataset", object_id=dataset_id, object_name=name,
                   description=f"Hard-deleted dataset: {name}")
        return {"status": "success", "dataset_id": dataset_id}
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Dataset not found")
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.delete("/curves/{curve_id}")
async def delete_curve(curve_id: str) -> Dict[str, Any]:
    try:
        conn = get_db.get_connection()
        name = hard_delete_curve(conn, curve_id)
        user = get_current_user(conn)
        log_action(conn, user_id=user[0], username=user[1], action_type="delete",
                   object_type="curve", object_id=curve_id, object_name=name,
                   description=f"Hard-deleted curve: {name}")
        return {"status": "success", "curve_id": curve_id}
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Curve not found")
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.delete("/text-curve-data/{curve_id}/{depth}")
async def delete_text_curve_data(curve_id: str, depth: float) -> Dict[str, Any]:
    try:
        conn = get_db.get_connection()
        deleted = delete_text_curve_row(conn, curve_id, depth)
        if deleted == 0:
            raise HTTPException(404, "Row not found")
        return {"deleted": deleted}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/text-curve-data/{curve_id}")
async def get_text_curve_data(curve_id: str) -> Dict[str, Any]:
    try:
        conn = get_db.get_connection()
        return {"tops": get_text_curve_rows(conn, curve_id)}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
