"""Loading pipeline routes — thin wrappers around service logic."""
from api.errors import server_error
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional
import uuid

from services.las_parser_service import parse_las_file
from services.loading_service import resolve_project, check_duplicate_well
from services.service_errors import ActiveProjectRequiredError, DatabaseLockError
from vault.vault import get_file_path
from database.connection import get_db

router = APIRouter(tags=["loading"])


class AnalyzeRequest(BaseModel):
    vault_file_path: str
    project_path: Optional[str] = None


@router.get("/debug-lasio")
def debug_lasio():
    import lasio, numpy as np, sys
    return {"status": "ok", "lasio_version": lasio.__version__, "numpy_version": np.__version__, "python_executable": sys.executable}


@router.post("/analyze")
def analyze_file(request: AnalyzeRequest):
    try:
        project_path = resolve_project(request.project_path)
        full_path = get_file_path(project_path, request.vault_file_path)
        result = parse_las_file(full_path, preview_only=True)
        well_name = result["well_metadata"].get("WELL")
        uwi = result["well_metadata"].get("UWI")
        duplicate = check_duplicate_well(
            get_db.get_connection(), well_name, uwi,
        ) if well_name or uwi else None
        return {
            "job_id": str(uuid.uuid4()),
            "parser_result": result,
            "duplicate_well": duplicate,
            "vault_file_path": request.vault_file_path,
        }
    except ActiveProjectRequiredError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except DatabaseLockError as exc:
        raise server_error(exc) from exc
