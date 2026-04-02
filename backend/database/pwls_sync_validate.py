"""PWLS background sync operations."""
import threading
from pathlib import Path
from typing import Optional
from database.connection import get_db
from database.connection_project import get_active_project
from .pwls_sync_sync import sync_pwls_properties


def _resolve_active_db_path() -> Optional[str]:
    active_project = get_active_project()
    project_path = active_project.get("project_path")
    if project_path:
        db_path = Path(project_path) / "project.duckdb"
        if db_path.exists():
            return str(db_path)
    db_path = getattr(get_db, "_db_path", None)
    if isinstance(db_path, str) and db_path and db_path != ":memory:":
        return db_path
    return None


def _sync_pwls_with_fresh_connection(db_path: str) -> None:
    import duckdb
    conn = duckdb.connect(db_path)
    try:
        sync_pwls_properties(conn)
    finally:
        conn.close()


def sync_pwls_in_background(_conn=None) -> threading.Thread:
    db_path = _resolve_active_db_path()
    if not db_path:
        thread = threading.Thread(target=lambda: None, daemon=True)
        thread.start()
        return thread
    thread = threading.Thread(target=_sync_pwls_with_fresh_connection, args=(db_path,), daemon=True)
    thread.start()
    return thread
