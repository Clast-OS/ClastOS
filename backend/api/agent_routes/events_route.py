from __future__ import annotations

import asyncio
import json

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import StreamingResponse

import api.agent as agent_api

router = APIRouter(prefix="/agent", tags=["agent"])


@router.get("/threads/{thread_id}/events")
async def get_agent_thread_events(
    thread_id: str, request: Request, since: int = 0
) -> StreamingResponse:
    thread = agent_api.thread_store.get(thread_id)
    if thread is None:
        raise HTTPException(status_code=404, detail="Thread not found")
    sent = [since]

    async def event_stream():
        while True:
            if await request.is_disconnected():
                break
            events = thread["events"]
            for event in events[sent[0]:]:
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
