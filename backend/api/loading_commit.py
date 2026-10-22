"""Loading pipeline - Commit route for LAS and CSV files."""
from api.errors import server_error
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional

from services.las_parser_service import detect_file_type
from services.commit_las_service import commit_las
from services.commit_dlis_service import commit_dlis
from services.commit_csv_service import commit_formation_csv
from services.commit_helpers import get_commit_context
from services.loading_service import ensure_project_connection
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
    # Omitted (None) loads every frame in every logical file. The agent passes
    # a logical file to narrow the load; a frame name loads just that frame.
    logical_file_index: Optional[int] = None
    frame_name: Optional[str] = None


def _is_dlis_request(vault_file_path: str) -> bool:
    lowered = (vault_file_path or "").lower()
    if lowered.endswith((".dlis", ".lis")):
        return True
    try:
        row = get_db.get_connection().execute(
            "SELECT file_type, file_name FROM vault_files WHERE file_id = ? OR file_path = ?",
            [vault_file_path, vault_file_path],
        ).fetchone()
    except Exception:
        return False
    if not row:
        return False
    return (row[0] or "").lower() == "dlis" or (row[1] or "").lower().endswith((".dlis", ".lis"))


def _resolve_project(request_path: Optional[str]) -> str:
    """Resolve project path and ensure DB connection."""
    project_path = request_path
    if not project_path:
        active = get_active_project()
        project_path = active.get("project_path") if active else None
    if not project_path:
        raise HTTPException(status_code=400, detail="No project is open.")
    try:
        ensure_project_connection(project_path)
    except Exception as e:
        raise server_error(e) from e
    return project_path


@router.post("/commit")
def commit_load(req: CommitRequest):
    """Read LAS/CSV/DLIS from vault, parse, and write to database.

    A DLIS file commits every depth-indexed frame as its own dataset named
    after the frame; DLIS has no single "one dataset per file" rule.
    """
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
    elif _is_dlis_request(req.vault_file_path):
        try:
            return commit_dlis(
                conn, project_path, req.vault_file_path, req.filename,
                user_id, project_id, req.logical_file_index, req.frame_name,
            )
        except (FileNotFoundError, RuntimeError, ValueError) as e:
            raise HTTPException(status_code=400, detail=str(e))
    else:
        try:
            return commit_las(conn, project_path, req.vault_file_path, req.filename, user_id, project_id)
        except (RuntimeError, ValueError) as e:
            raise HTTPException(status_code=400, detail=str(e))
