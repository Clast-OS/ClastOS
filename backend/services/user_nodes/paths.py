from __future__ import annotations

import os
from pathlib import Path

from database.connection_project import get_active_project

PROJECT_DIRNAME = "UserNodes"
DEFAULT_GLOBAL_DIR = Path.home() / "ClastOS" / "UserNodes"


def global_user_nodes_path() -> Path:
    raw = os.environ.get("CLASTOS_USER_NODE_LIBRARY")
    return Path(raw).expanduser() if raw else DEFAULT_GLOBAL_DIR


def project_user_nodes_path() -> Path | None:
    path = get_active_project().get("project_path")
    return (Path(path) / PROJECT_DIRNAME) if path else None


def library_roots() -> list[tuple[str, Path]]:
    roots: list[tuple[str, Path]] = [("global", global_user_nodes_path())]
    project = project_user_nodes_path()
    if project is not None:
        roots.append(("project", project))
    return roots
