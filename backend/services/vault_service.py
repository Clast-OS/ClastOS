"""Service layer for vault project-path resolution with self-heal."""
import os
from typing import Dict, Any, Optional


def resolve_vault_project_path(
    project_path: Optional[str],
    active: Dict[str, Any],
) -> Optional[str]:
    """Return the resolved project path, reinitialising the DB if needed."""
    path = project_path or active.get("project_path")
    if not active.get("project_id") and path:
        from database.connection import get_db
        from database.connection_project import get_active_project
        db_path = os.path.join(path, "project.duckdb")
        if os.path.exists(db_path):
            get_db.initialize(db_path)
    return path
