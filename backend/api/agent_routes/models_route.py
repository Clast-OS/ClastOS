from fastapi import APIRouter

import api.agent as agent_api
from api.agent_models import AgentConnectBody, AgentModelsBody

router = APIRouter(prefix="/agent", tags=["agent"])


@router.get("/models")
def get_agent_models(profile_id: str) -> dict[str, object]:
    return {"models": agent_api.list_models(agent_api.get_profile(profile_id))}


@router.post("/models")
def post_agent_models(body: AgentModelsBody) -> dict[str, object]:
    profile = agent_api.get_profile(body.profile_id)
    if body.api_key:
        profile = {**profile, "api_key": body.api_key}
    return {"models": agent_api.list_models(profile)}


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
