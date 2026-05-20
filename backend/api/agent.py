from __future__ import annotations

import asyncio
import json

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import StreamingResponse

from agent import (
    all_profiles, approval_store, cancel_thread, connect_profile,
    delete_profile, get_profile, list_models, manifest, provider_defs,
    resume_in_thread, run_in_thread, thread_store, upsert_profile,
)
from agent.slash_loop import run_slash_in_thread
from agent.slash_parse import has_slash_command
from api.agent_models import (
    AgentChatBody, AgentChatResponse, AgentConnectBody,
    AgentModelsBody, AgentOauthBody, AgentProfileBody, AgentProfilePatch,
)
from database.connection_project import get_active_project
from services.agent_context import agent_context_service

router = APIRouter(prefix="/agent", tags=["agent"])


def _apply_chat_snapshot(request: Request, snapshot) -> None:
    request.app.state.agent_context = agent_context_service
    agent_context_service.put(snapshot)


# ── Provider & profile management ────────────────────────────────────────────

@router.get("/providers")
def get_agent_providers():
    return {"providers": provider_defs()}


@router.get("/profiles")
def get_agent_profiles():
    return {"profiles": all_profiles()}


@router.post("/profiles")
def post_agent_profile(body: AgentProfileBody):
    return upsert_profile(body.model_dump())


@router.patch("/profiles/{profile_id}")
def patch_agent_profile(profile_id: str, body: AgentProfilePatch):
    return upsert_profile(body.model_dump(exclude_none=True), profile_id)


@router.delete("/profiles/{profile_id}", status_code=204)
def delete_agent_profile(profile_id: str):
    delete_profile(profile_id)


@router.get("/models")
def get_agent_models(profile_id: str):
    return {"models": list_models(get_profile(profile_id))}


@router.post("/models")
def post_agent_models(body: AgentModelsBody):
    profile = get_profile(body.profile_id)
    if body.api_key:
        profile = {**profile, "api_key": body.api_key}
    return {"models": list_models(profile)}


@router.post("/profiles/{profile_id}/connect")
def post_agent_connect(profile_id: str, body: AgentConnectBody):
    profile = get_profile(profile_id) if body.api_key is None else {**get_profile(profile_id), "api_key": body.api_key}
    result = connect_profile(profile)
    if result.get("status") == "connected":
        upsert_profile({"supports_tools": bool(result.get("selected_model_supports_tools"))}, profile_id)
    return result


@router.post("/profiles/{profile_id}/oauth/start")
def post_agent_oauth_start(profile_id: str):
    kind = get_profile(profile_id)["provider_kind"]
    return {"status": "disabled", "reason": f"OAuth not available for {kind} in this build"}


@router.post("/profiles/{profile_id}/oauth/complete")
def post_agent_oauth_complete(_profile_id: str, _body: AgentOauthBody):
    return {"status": "disabled"}


@router.delete("/profiles/{profile_id}/auth")
def delete_agent_auth(profile_id: str):
    return upsert_profile({"api_key": None, "oauth_access_token": None, "oauth_refresh_token": None}, profile_id)


# ── Manifest ──────────────────────────────────────────────────────────────────

@router.get("/manifest")
def get_agent_manifest():
    return {"tools": manifest(), "providers": provider_defs()}


# ── Chat (async, returns thread_id immediately) ───────────────────────────────

@router.post("/chat", response_model=AgentChatResponse)
async def post_agent_chat(body: AgentChatBody, request: Request):
    profile = get_profile(body.profile_id)
    if body.api_key:
        profile = {**profile, "api_key": body.api_key}
    if body.ui_snapshot:
        _apply_chat_snapshot(request, body.ui_snapshot)
    active = get_active_project()
    thread = thread_store.get(body.thread_id or "") or thread_store.create(profile["id"], project_id=active.get("project_id", ""))
    thread_id = thread["thread_id"]
    thread_store.reset_done(thread_id)

    message = body.message.strip()
    if has_slash_command(message) and active.get("project_id"):
        loop = asyncio.get_event_loop()
        loop.run_in_executor(None, run_slash_in_thread, profile["id"], thread_id, message)
        return AgentChatResponse(thread_id=thread_id, status="started")

    loop = asyncio.get_event_loop()
    loop.run_in_executor(None, run_in_thread, profile, thread_id, body.message)
    return AgentChatResponse(thread_id=thread_id, status="started")


# ── Thread management ─────────────────────────────────────────────────────────

@router.get("/threads")
def list_agent_threads(limit: int = 50):
    return {"threads": thread_store.list_threads(limit)}


@router.get("/threads/{thread_id}")
def get_agent_thread(thread_id: str):
    thread = thread_store.get(thread_id)
    if thread is None:
        raise HTTPException(status_code=404, detail="Thread not found")
    return {k: v for k, v in thread.items() if not k.startswith("_")}


@router.delete("/threads/{thread_id}", status_code=204)
def delete_agent_thread(thread_id: str):
    thread_store.delete_thread(thread_id)


# ── SSE event stream ──────────────────────────────────────────────────────────

@router.get("/threads/{thread_id}/events")
async def get_agent_thread_events(thread_id: str, request: Request, since: int = 0):
    thread = thread_store.get(thread_id)
    if thread is None:
        raise HTTPException(status_code=404, detail="Thread not found")

    sent = [since]

    async def event_stream():
        while True:
            if await request.is_disconnected():
                break
            events: list = thread["events"]
            new_events = events[sent[0]:]
            for event in new_events:
                sent[0] += 1
                yield f"data: {json.dumps(event)}\n\n"
            if thread.get("_done") and sent[0] >= len(thread["events"]):
                break
            await asyncio.sleep(0.1)

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


# ── Cancellation ──────────────────────────────────────────────────────────────

@router.post("/threads/{thread_id}/cancel")
def post_agent_cancel(thread_id: str):
    thread = thread_store.get(thread_id)
    if thread is None:
        raise HTTPException(status_code=404, detail="Thread not found")
    cancel_thread(thread_id)
    return {"status": "cancelling", "thread_id": thread_id}


# ── Approvals ─────────────────────────────────────────────────────────────────

@router.post("/tool-approvals/{approval_id}")
def post_agent_approval(approval_id: str):
    thread_id = approval_store.get_thread_id(approval_id)
    if thread_id is None:
        raise HTTPException(status_code=404, detail="Approval not found or already resolved")
    approval_store.remove(approval_id)
    resume_in_thread(thread_id, approved=True)
    return {"status": "approved", "thread_id": thread_id}


@router.post("/tool-approvals/{approval_id}/reject")
def post_agent_approval_reject(approval_id: str):
    thread_id = approval_store.get_thread_id(approval_id)
    if thread_id is None:
        raise HTTPException(status_code=404, detail="Approval not found or already resolved")
    approval_store.remove(approval_id)
    resume_in_thread(thread_id, approved=False)
    return {"status": "rejected", "thread_id": thread_id}
