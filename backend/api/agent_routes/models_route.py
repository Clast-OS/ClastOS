from fastapi import APIRouter, HTTPException

import api.agent as agent_api
from agent.error_text import provider_error_text
from api.agent_models import AgentConnectBody, AgentModelsBody

router = APIRouter(prefix="/agent", tags=["agent"])


@router.get("/models")
def get_agent_models(profile_id: str) -> dict[str, object]:
    profile = agent_api.get_profile(profile_id)
    try:
        return {"models": agent_api.list_models(profile)}
    except Exception as exc:
        raise HTTPException(status_code=502, detail=provider_error_text(exc)) from exc


@router.post("/models")
def post_agent_models(body: AgentModelsBody) -> dict[str, object]:
    profile = agent_api.get_profile(body.profile_id)
    if body.api_key:
        profile = {**profile, "api_key": body.api_key}
    try:
        return {"models": agent_api.list_models(profile)}
    except Exception as exc:
        raise HTTPException(status_code=502, detail=provider_error_text(exc)) from exc


@router.post("/profiles/{profile_id}/connect")
def post_agent_connect(profile_id: str, body: AgentConnectBody) -> dict[str, object]:
    profile = agent_api.get_profile(profile_id)
    if body.api_key is not None:
        profile = {**profile, "api_key": body.api_key}
    result = agent_api.connect_profile(profile)
    if result.get("status") == "connected":
        agent_api.upsert_profile(
            {"supports_tools": bool(result.get("selected_model_supports_tools"))},
            profile_id,
        )
    return result
