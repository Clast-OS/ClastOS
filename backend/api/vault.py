from fastapi import APIRouter, HTTPException, Query, Request
from pydantic import BaseModel
from typing import List, Dict, Any, Optional
from vault import vault
from database.connection import get_active_project
import os

router = APIRouter(prefix="/vault", tags=["vault"])

class VaultStoreRequest(BaseModel):
    project_path: Optional[str] = None
    source_file_path: str
    well_id: Optional[str] = None

@router.post("/store")
async def store_file(req: VaultStoreRequest) -> Dict[str, Any]:
    active = get_active_project()
    path = req.project_path or active.get("project_path")

    if not active["project_id"] and path:
        # Self-heal
        from database.connection import get_db
        db_path = os.path.join(path, 'project.duckdb')
        if os.path.exists(db_path):
            get_db.initialize(db_path)
            active = get_active_project()

    if not path:
         raise HTTPException(status_code=400, detail="No project is currently open")
         
    try:
        # Pydantic handles validation and parsing automatically
        return vault.store_file(path, req.source_file_path, "SYSTEM", req.well_id)
    except FileNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/verify/{file_id}")
async def verify_file(file_id: str, project_path: Optional[str] = None) -> Dict[str, Any]:
    active = get_active_project()
    path = project_path or active.get("project_path")

    if not active["project_id"] and path:
        # Self-heal
        from database.connection import get_db
        db_path = os.path.join(path, 'project.duckdb')
        if os.path.exists(db_path):
            get_db.initialize(db_path)
            active = get_active_project()

    if not path:
         raise HTTPException(status_code=400, detail="No project is currently open")

    try:
        matches = vault.verify_file(path, file_id)
        return {"file_id": file_id, "is_verified": matches}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/files")
async def list_files() -> List[Dict[str, Any]]:
    try:
        return vault.list_vault_files()
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
