from dataclasses import dataclass
from typing import Any


@dataclass
class AgentDeps:
    project_id: str | None
    user: dict[str, Any]
    thread_id: str
    active_project_path: str | None
    profile_id: str | None = None
    current_well_id: str | None = None
    current_canvas_id: str | None = None
