from __future__ import annotations

import asyncio

from fastapi import APIRouter, Request

import api.agent as agent_api
from api.agent_models import AgentChatBody, AgentChatResponse
from database.connection_project import get_active_project
from services.agent_context import agent_context_service

router = APIRouter(prefix="/agent", tags=["agent"])


def _apply_chat_snapshot(request: Request, snapshot: object) -> None:
    request.app.state.agent_context = agent_context_service
    agent_context_service.put(snapshot)


@router.post("/chat", response_model=AgentChatResponse)
async def post_agent_chat(body: AgentChatBody, request: Request) -> AgentChatResponse:
    profile = agent_api.get_profile(body.profile_id)
    if body.api_key:
        profile = {**profile, "api_key": body.api_key}
    if body.ui_snapshot:
        _apply_chat_snapshot(request, body.ui_snapshot)
    active = get_active_project()
    thread = agent_api.thread_store.get(body.thread_id or "")
    if thread is None:
        thread = agent_api.thread_store.create(
            profile["id"], project_id=active.get("project_id", "")
        )
    thread_id = thread["thread_id"]
    agent_api.thread_store.reset_done(thread_id)
    message = body.message.strip()
    if agent_api.has_slash_command(message) and active.get("project_id"):
        loop = asyncio.get_event_loop()
        loop.run_in_executor(
            None, agent_api.run_slash_in_thread, profile["id"], thread_id, message
        )
        return AgentChatResponse(thread_id=thread_id, status="started")
    asyncio.get_event_loop().run_in_executor(
        None, agent_api.run_in_thread, profile, thread_id, body.message
    )
    return AgentChatResponse(thread_id=thread_id, status="started")
