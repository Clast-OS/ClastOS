"""Loading service — project resolution and duplicate well detection."""
import os
from typing import Optional

from database.connection import get_db
from database.connection_project import get_active_project
from services.service_errors import ActiveProjectRequiredError, DatabaseLockError


def resolve_project(request_path: Optional[str]) -> str:
    """Resolve project path and ensure DB connection matches that project."""
    project_path = request_path
    if not project_path:
        active = get_active_project()
        project_path = active.get("project_path") if active else None
    if not project_path:
        raise ActiveProjectRequiredError("No project is open.")
    try:
        ensure_project_connection(project_path)
    except Exception as e:
        raise DatabaseLockError(f"Database lock error: {str(e)}") from e
    return project_path


def ensure_project_connection(project_path: str) -> None:
    """Point the global DuckDB handle at project_path when it differs.

    Vault lookup and commit both read through get_db. An explicit
    project_path must win over a stale active-project handle (e.g. the
    Electron app reopened another project between store and analyze).
    """
    db_path = os.path.join(project_path, "project.duckdb")
    if not os.path.exists(db_path):
        raise ActiveProjectRequiredError(f"Project database not found at {db_path}.")
    if getattr(get_db, "_db_path", None) == db_path and get_db._connection is not None:
        return
    get_db.initialize(db_path)


def check_duplicate_well(conn, well_name: Optional[str], uwi: Optional[str]) -> Optional[dict]:
    """Check if a well with the same name or UWI already exists."""
    if not well_name and not uwi:
        return None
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
        return {"well_id": existing[0], "name": existing[1], "date_loaded": existing[2].isoformat() if existing[2] else None}
    return None
