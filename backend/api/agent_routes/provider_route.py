from fastapi import APIRouter

import api.agent as agent_api

router = APIRouter(prefix="/agent", tags=["agent"])


@router.get("/providers")
def get_agent_providers() -> dict[str, object]:
    return {"providers": agent_api.provider_defs()}


@router.get("/manifest")
def get_agent_manifest() -> dict[str, object]:
    return {"tools": agent_api.manifest(), "providers": agent_api.provider_defs()}
