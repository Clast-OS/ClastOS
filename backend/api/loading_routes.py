"""Loading pipeline routes - Analyze and Commit LAS files.

Route layer only - thin wrappers around service logic.
"""
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import List, Optional, Dict, Any
import uuid
from services.las_parser_service import parse_las_file, detect_file_type
from services.dataset_import_service import import_formation_tops_csv, get_unique_dataset_name
from database.connection import get_db, get_active_project
from vault.vault import get_file_path
from database.project_service import cleanup_empty_curves

router = APIRouter(tags=["loading"])


class AnalyzeRequest(BaseModel):
    vault_file_path: str
    project_path: Optional[str] = None


class CommitRequest(BaseModel):
    project_path: Optional[str] = None
    vault_file_path: str
    filename: str
    formation_column: Optional[str] = None
    depth_column: Optional[str] = None
    well_id: Optional[str] = None
    data_start_row: int = 2
    depth_unit: str = "m"
    project_unit: str = "m"


def _resolve_project(request_path: Optional[str]) -> str:
    """Resolve project path and ensure DB connection."""
    project_path = request_path
    if not project_path:
        active = get_active_project()
        project_path = active.get("project_path") if active else None

    if not project_path:
        raise HTTPException(status_code=400, detail="No project is open.")

    db_path = project_path / "project.duckdb" if hasattr(project_path, "__truediv__") else f"{project_path}/project.duckdb"
    try:
        get_db.get_connection()
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Database lock error: {str(e)}")

    return project_path


def _get_las_full_path(project_path: str, vault_file_path: str) -> str:
    """Get absolute path to LAS file in vault."""
    try:
        return get_file_path(project_path, vault_file_path)
    except (ValueError, FileNotFoundError) as e:
        raise HTTPException(status_code=404, detail=f"Vault file not found: {e}")


@router.get("/debug-lasio")
def debug_lasio():
    """Diagnostic endpoint to verify lasio environment."""
    import lasio
    import numpy as np
    import sys

    return {
        "status": "ok",
        "lasio_version": lasio.__version__,
        "numpy_version": np.__version__,
        "python_executable": sys.executable,
    }


@router.post("/analyze")
async def analyze_file(request: AnalyzeRequest):
    """Parse a LAS file from vault using lasio and return a preview."""
    project_path = _resolve_project(request.project_path)
    full_path = _get_las_full_path(project_path, request.vault_file_path)

    result = parse_las_file(full_path, preview_only=True)

    # Check for duplicate well
    well_name = result["well_metadata"].get("WELL")
    uwi = result["well_metadata"].get("UWI")
    duplicate = None

    if well_name or uwi:
        conn = get_db.get_connection()
        query = "SELECT well_id, well_name, date_loaded FROM wells WHERE "
        params = []
        if well_name and uwi:
            query += "well_name = ? OR uwi = ?"
            params = [well_name, uwi]
        elif well_name:
            query += "well_name = ?"
            params = [well_name]
        else:
            query += "uwi = ?"
            params = [uwi]

        existing = conn.execute(query, params).fetchone()
        if existing:
            duplicate = {
                "well_id": existing[0],
                "name": existing[1],
                "date_loaded": existing[2].isoformat() if existing[2] else None,
            }

    return {
        "job_id": str(uuid.uuid4()),
        "parser_result": result,
        "duplicate_well": duplicate,
        "vault_file_path": request.vault_file_path,
    }
