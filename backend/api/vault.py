from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import List, Dict, Any, Optional
from vault import vault
from database.connection_project import get_active_project
from services.vault_service import resolve_vault_project_path

router = APIRouter(prefix="/vault", tags=["vault"])


class VaultStoreRequest(BaseModel):
    project_path: Optional[str] = None
    source_file_path: str
    well_id: Optional[str] = None


@router.post("/store")
async def store_file(req: VaultStoreRequest) -> Dict[str, Any]:
    path = resolve_vault_project_path(req.project_path, get_active_project())
    if not path:
        raise HTTPException(status_code=400, detail="No project is currently open")
    try:
        return vault.store_file(path, req.source_file_path, "SYSTEM", req.well_id)
    except FileNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/verify/{file_id}")
async def verify_file(file_id: str, project_path: Optional[str] = None) -> Dict[str, Any]:
    path = resolve_vault_project_path(project_path, get_active_project())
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
