from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse

from agent import all_profiles, connect_profile, delete_profile, get_profile, list_models, manifest, provider_defs, run_chat, thread_store, upsert_profile
from api.agent_models import AgentChatBody, AgentConnectBody, AgentOauthBody, AgentProfileBody, AgentProfilePatch

router = APIRouter(prefix="/agent", tags=["agent"])
@router.get("/providers")
def get_agent_providers(): return {"providers": provider_defs()}
@router.get("/profiles")
def get_agent_profiles(): return {"profiles": all_profiles()}
@router.post("/profiles")
def post_agent_profile(body: AgentProfileBody): return upsert_profile(body.model_dump())
@router.patch("/profiles/{profile_id}")
def patch_agent_profile(profile_id: str, body: AgentProfilePatch): return upsert_profile(body.model_dump(exclude_none=True), profile_id)
@router.delete("/profiles/{profile_id}", status_code=204)
def delete_agent_profile(profile_id: str): delete_profile(profile_id)


@router.get("/models")
def get_agent_models(profile_id: str): return {"models": list_models(get_profile(profile_id))}


@router.post("/profiles/{profile_id}/connect")
def post_agent_connect(profile_id: str, body: AgentConnectBody):
    profile = get_profile(profile_id) if body.api_key is None else {**get_profile(profile_id), "api_key": body.api_key}
    return connect_profile(profile)


@router.post("/profiles/{profile_id}/oauth/start")
def post_agent_oauth_start(profile_id: str): return {"status": "disabled", "reason": f"OAuth not available for {get_profile(profile_id)['provider_kind']} in this build"}


@router.post("/profiles/{profile_id}/oauth/complete")
def post_agent_oauth_complete(_profile_id: str, _body: AgentOauthBody): return {"status": "disabled"}


@router.delete("/profiles/{profile_id}/auth")
def delete_agent_auth(profile_id: str): return upsert_profile({"api_key": None, "oauth_access_token": None, "oauth_refresh_token": None}, profile_id)


@router.get("/manifest")
def get_agent_manifest(): return {"tools": manifest(), "providers": provider_defs()}


@router.post("/chat")
def post_agent_chat(body: AgentChatBody):
    profile = get_profile(body.profile_id)
    thread = thread_store.get(body.thread_id or "") or thread_store.create(profile["id"])
    return run_chat(profile, thread["thread_id"], body.message)


@router.get("/threads/{thread_id}")
def get_agent_thread(thread_id: str):
    thread = thread_store.get(thread_id)
    if thread is None: raise HTTPException(status_code=404, detail="Thread not found")
    return thread


@router.get("/threads/{thread_id}/events")
def get_agent_thread_events(thread_id: str):
    thread = thread_store.get(thread_id)
    if thread is None: raise HTTPException(status_code=404, detail="Thread not found")
    async def stream(): yield f"data: {thread['events']}\n\n"
    return StreamingResponse(stream(), media_type="text/event-stream")


@router.post("/tool-approvals/{approval_id}")
def post_agent_approval(_approval_id: str): raise HTTPException(status_code=404, detail="Approval not found")


@router.post("/tool-approvals/{approval_id}/reject")
def post_agent_approval_reject(_approval_id: str): raise HTTPException(status_code=404, detail="Approval not found")
