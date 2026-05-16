from __future__ import annotations

from pathlib import Path

from database.connection_project import get_active_project

SOP_DIRNAME = "UserSOPs"


def sop_root() -> Path | None:
    project_path = get_active_project().get("project_path")
    return Path(project_path) / SOP_DIRNAME if project_path else None
