from __future__ import annotations

import asyncio

from fastapi import APIRouter

from agent.runtime_store import thread_store
from agent.slash_index import command_index
from agent.slash_loop import run_slash_in_thread
from api.agent_models import AgentChatBody, AgentChatResponse
from database.connection import get_db

router = APIRouter(prefix="/agent/commands", tags=["agent"])


@router.get("")
def get_agent_commands():
    with get_db.locked_connection() as conn:
        return {"commands": command_index(conn)}


@router.post("/dispatch", response_model=AgentChatResponse)
async def post_agent_command_dispatch(body: AgentChatBody):
    thread = thread_store.get(body.thread_id or "") or thread_store.create(body.profile_id)
    thread_id = thread["thread_id"]
    loop = asyncio.get_event_loop()
    loop.run_in_executor(None, run_slash_in_thread, body.profile_id, thread_id, body.message)
    return AgentChatResponse(thread_id=thread_id, status="started")
