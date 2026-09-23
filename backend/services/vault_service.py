"""Service layer for vault project-path resolution with self-heal."""
import os
from typing import Dict, Any, Optional


def resolve_vault_project_path(
    project_path: Optional[str],
    active: Dict[str, Any],
) -> Optional[str]:
    """Return the resolved project path, reinitialising the DB if needed."""
    path = project_path or active.get("project_path")
    if not path:
        return path
    from database.connection import get_db
    db_path = os.path.join(path, "project.duckdb")
    if not os.path.exists(db_path):
        return path
    needs_switch = (
        not active.get("project_id")
        or getattr(get_db, "_db_path", None) != db_path
        or get_db._connection is None
    )
    if needs_switch:
        get_db.initialize(db_path)
    return path
