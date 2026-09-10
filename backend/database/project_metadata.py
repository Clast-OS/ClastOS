"""Project metadata and discovery."""
import logging
import os
import duckdb
from typing import Dict, Any
from .connection import get_db
from .project_db_connect import open_project_database

logger = logging.getLogger(__name__)


def get_project_metadata(project_path: str) -> Dict[str, Any]:
    """Read basic metadata from a project's duckdb."""
    db_path = os.path.join(project_path, 'project.duckdb')
    if not os.path.exists(db_path):
        raise FileNotFoundError(f"Project database not found at {db_path}")
    conn = None
    is_temp = False
    try:
        active_conn = get_db.get_connection()
        if hasattr(get_db, '_db_path') and get_db._db_path == db_path:
            conn = active_conn
    except Exception:
        pass
    if conn is None:
        conn = open_project_database(db_path)
        is_temp = True
    try:
        project = conn.execute("SELECT project_name, coordinate_system, unit_system, created_date, last_modified FROM projects LIMIT 1").fetchone()
        well_count_row = conn.execute("SELECT COUNT(*) FROM wells WHERE is_active = TRUE").fetchone()
        well_count = well_count_row[0] if well_count_row else 0
        if not project:
            return {"name": os.path.basename(project_path), "path": project_path, "coordinate_system": None, "unit_system": None, "created_at": None, "last_modified": None, "well_count": 0, "status": "empty"}
        return {"name": project[0], "path": project_path, "coordinate_system": project[1], "unit_system": project[2], "created_at": project[3].isoformat() if project[3] else None, "last_modified": project[4].isoformat() if project[4] else None, "well_count": well_count, "status": "active"}
    finally:
        if is_temp:
            conn.close()


def discover_projects(base_path: str) -> list[Dict[str, Any]]:
    """Scan base_path for folders containing project.duckdb."""
    if not os.path.exists(base_path):
        return []
    projects = []
    for item in os.listdir(base_path):
        item_path = os.path.join(base_path, item)
        if os.path.isdir(item_path) and os.path.exists(os.path.join(item_path, 'project.duckdb')):
            try:
                projects.append(get_project_metadata(item_path))
            except Exception as e:
                logger.warning("Error reading project at %s: %s", item_path, e)
    return projects


def open_project(project_path: str, force: bool = False) -> Dict[str, Any]:
    """Open a project by initializing the global connection."""
    db_path = os.path.join(project_path, 'project.duckdb')
    if not os.path.exists(db_path):
        raise FileNotFoundError(f"Project database not found at {db_path}")
    get_db.initialize(db_path, force=force)
    return get_project_metadata(project_path)


def cleanup_empty_curves(conn: duckdb.DuckDBPyConnection) -> None:
    """Remove curves and curve data that failed to load (point_count = 0)."""
    conn.execute("DELETE FROM curve_data WHERE curve_id IN (SELECT curve_id FROM curves WHERE point_count = 0)")
    conn.execute("DELETE FROM curves WHERE point_count = 0")


def cleanup_empty_datasets(conn: duckdb.DuckDBPyConnection) -> None:
    """Remove empty curves, then orphaned datasets with no remaining curves."""
    cleanup_empty_curves(conn)
    conn.execute("DELETE FROM datasets WHERE dataset_id NOT IN (SELECT DISTINCT dataset_id FROM curves)")
