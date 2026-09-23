from fastapi import APIRouter, HTTPException

import api.agent as agent_api
from agent.error_text import provider_error_text
from agent.local_server import ensure_local_server, local_server_status, stop_local_server

router = APIRouter(prefix="/agent", tags=["agent"])


@router.get("/profiles/{profile_id}/local-server/status")
def get_local_server_status(profile_id: str) -> dict[str, object]:
    return local_server_status(agent_api.get_profile(profile_id))


@router.post("/profiles/{profile_id}/local-server/start")
def post_local_server_start(profile_id: str) -> dict[str, object]:
    profile = agent_api.get_profile(profile_id)
    try:
        result = ensure_local_server(profile)
        return {**result, **local_server_status(profile)}
    except Exception as exc:
        raise HTTPException(status_code=502, detail=provider_error_text(exc)) from exc


@router.post("/profiles/{profile_id}/local-server/stop")
def post_local_server_stop(profile_id: str) -> dict[str, object]:
    stopped = stop_local_server(profile_id)
    return {"stopped": stopped}
