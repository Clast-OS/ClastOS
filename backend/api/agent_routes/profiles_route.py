from fastapi import APIRouter

import api.agent as agent_api
from api.agent_models import AgentProfileBody, AgentProfilePatch

router = APIRouter(prefix="/agent", tags=["agent"])


@router.get("/profiles")
def get_agent_profiles() -> dict[str, object]:
    return {"profiles": agent_api.all_profiles()}


@router.post("/profiles")
def post_agent_profile(body: AgentProfileBody) -> dict[str, object]:
    return agent_api.upsert_profile(body.model_dump())


@router.patch("/profiles/{profile_id}")
def patch_agent_profile(
    profile_id: str, body: AgentProfilePatch
) -> dict[str, object]:
    return agent_api.upsert_profile(body.model_dump(exclude_none=True), profile_id)


@router.delete("/profiles/{profile_id}", status_code=204)
def delete_agent_profile(profile_id: str) -> None:
    agent_api.delete_profile(profile_id)
