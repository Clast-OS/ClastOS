"""Curve service — project management and display defaults."""
from __future__ import annotations
from typing import Any, Dict, List
import duckdb
import os
from database.connection import get_db
from database.connection_project import get_active_project
from database.display_defaults import get_display_defaults
from database.auto_layout import get_auto_layout
from database.pwls_sync import get_pwls_status, sync_pwls_in_background, sync_pwls_properties


def _get_connection() -> duckdb.DuckDBPyConnection:
    active_project = get_active_project()
    if not active_project.get("project_id") or not active_project.get("project_path"):
        raise RuntimeError("No project is open.")
    return get_db.get_connection()


def set_active_project_from_path(project_path: str) -> tuple[str, str]:
    """Initialize database connection for a project."""
    db_path = os.path.join(project_path, "project.duckdb")
    if not os.path.exists(db_path):
        raise FileNotFoundError("Project database not found.")
    with get_db.locked_connection() as _:
        get_db.initialize(db_path)
        conn = get_db.get_connection()
        project_row = conn.execute(
            "SELECT project_id, project_name FROM projects LIMIT 1",
        ).fetchone()
    if project_row is None:
        raise FileNotFoundError("Project metadata not found.")
    from database.connection_project import set_active_project
    set_active_project(project_row[0], project_path, project_row[1])
    sync_pwls_in_background(conn)
    return project_row[0], project_row[1]


def get_display_defaults_service(conn: duckdb.DuckDBPyConnection, curve_name: str,
                                  existing_colors: List[str]) -> Dict[str, Any]:
    """Get display defaults for a curve."""
    return get_display_defaults(conn, curve_name, existing_colors)


def get_auto_layout_service(conn: duckdb.DuckDBPyConnection, well_id: str) -> Dict[str, Any]:
    """Get auto layout for a well."""
    return get_auto_layout(conn, well_id)


def get_pwls_status_service(conn: duckdb.DuckDBPyConnection) -> Dict[str, Any]:
    """Get PWLS sync status."""
    return get_pwls_status(conn)


def sync_pwls_service(conn: duckdb.DuckDBPyConnection) -> Dict[str, Any]:
    """Sync PWLS properties."""
    sync_result = sync_pwls_properties(conn)
    status = get_pwls_status(conn)
    return {**status, **sync_result}
