from __future__ import annotations

from fastapi import APIRouter, HTTPException

import api.agent as agent_api

router = APIRouter(prefix="/agent", tags=["agent"])


@router.get("/threads")
def list_agent_threads(limit: int = 50) -> dict[str, object]:
    return {"threads": agent_api.thread_store.list_threads(limit)}


@router.get("/threads/{thread_id}")
def get_agent_thread(thread_id: str) -> dict[str, object]:
    thread = agent_api.thread_store.get(thread_id)
    if thread is None:
        raise HTTPException(status_code=404, detail="Thread not found")
    return {key: value for key, value in thread.items() if not key.startswith("_")}


@router.delete("/threads/{thread_id}", status_code=204)
def delete_agent_thread(thread_id: str) -> None:
    agent_api.thread_store.delete_thread(thread_id)


@router.post("/threads/{thread_id}/cancel")
def post_agent_cancel(thread_id: str) -> dict[str, str]:
    thread = agent_api.thread_store.get(thread_id)
    if thread is None:
        raise HTTPException(status_code=404, detail="Thread not found")
    agent_api.cancel_thread(thread_id)
    return {"status": "cancelling", "thread_id": thread_id}
