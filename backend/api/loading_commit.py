"""Loading pipeline - Commit route for LAS and CSV files."""
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional

from services.las_parser_service import detect_file_type
from services.commit_las_service import commit_las
from services.commit_csv_service import commit_formation_csv
from services.commit_helpers import get_commit_context
from database.connection import get_db
from database.connection_project import get_active_project

router = APIRouter(tags=["loading"])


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
    try:
        get_db.get_connection()
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Database lock error: {str(e)}")
    return project_path


@router.post("/commit")
def commit_load(req: CommitRequest):
    """Read LAS/CSV from vault, parse, and write to database."""
    project_path = _resolve_project(req.project_path)
    file_type = detect_file_type(f"{project_path}/{req.vault_file_path}")

    conn = get_db.get_connection()
    project_id, user_id = get_commit_context(conn)

    if file_type == "csv":
        try:
            return commit_formation_csv(
                conn, project_path, req.vault_file_path, req.filename,
                req.well_id, req.formation_column, req.depth_column,
                req.data_start_row, req.depth_unit, req.project_unit,
            )
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e))
    else:
        return commit_las(conn, project_path, req.vault_file_path, req.filename, user_id, project_id)
