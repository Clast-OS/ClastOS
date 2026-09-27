from typing import Dict, Optional

_active_project: Dict[str, Optional[str]] = {
    "project_id": None,
    "project_path": None,
    "project_name": None,
}


def set_active_project(project_id: str, project_path: str, project_name: str) -> None:
    _active_project["project_id"] = project_id
    _active_project["project_path"] = project_path
    _active_project["project_name"] = project_name


def clear_active_project() -> None:
    """Forget the open project. Closing must leave no stale in-memory session
    behind, or later writes run against the wrong database under an old id."""
    _active_project["project_id"] = None
    _active_project["project_path"] = None
    _active_project["project_name"] = None


def get_active_project() -> dict:
    return _active_project
