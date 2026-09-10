from __future__ import annotations

from api.errors import server_error
from fastapi import APIRouter, HTTPException

from api.curve_models import SetActiveProjectRequest
from services.curve_service import set_active_project_from_path

router = APIRouter(tags=["curves"])


@router.post("/dev/set-active-project")
def dev_set_active_project(req: SetActiveProjectRequest) -> dict[str, str]:
    try:
        project_id, project_name = set_active_project_from_path(req.project_path)
        return {
            "status": "success",
            "project_id": project_id,
            "project_name": project_name,
            "project_path": req.project_path,
        }
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise server_error(exc) from exc
