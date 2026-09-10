from fastapi import APIRouter

import api.agent as agent_api
from api.agent_models import AgentOauthBody

router = APIRouter(prefix="/agent", tags=["agent"])


@router.post("/profiles/{profile_id}/oauth/start")
def post_agent_oauth_start(profile_id: str) -> dict[str, str]:
    kind = agent_api.get_profile(profile_id)["provider_kind"]
    return {
        "status": "disabled",
        "reason": f"OAuth not available for {kind} in this build",
    }


@router.post("/profiles/{profile_id}/oauth/complete")
def post_agent_oauth_complete(
    _profile_id: str, _body: AgentOauthBody
) -> dict[str, str]:
    return {"status": "disabled"}


@router.delete("/profiles/{profile_id}/auth")
def delete_agent_auth(profile_id: str) -> dict[str, object]:
    return agent_api.upsert_profile(
        {"api_key": None, "oauth_access_token": None, "oauth_refresh_token": None},
        profile_id,
    )
