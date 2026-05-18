from __future__ import annotations

from fastapi import APIRouter, Request

from agent.context_models import AgentContextReset, UIStateSnapshot
from services.agent_context import agent_context_service

router = APIRouter(prefix="/agent/context", tags=["agent"])


@router.get("")
def get_agent_context():
    snapshot = agent_context_service.get()
    return {"snapshot": snapshot.model_dump() if snapshot else None}


@router.put("")
def put_agent_context(body: UIStateSnapshot, request: Request):
    request.app.state.agent_context = agent_context_service
    return {"snapshot": agent_context_service.put(body).model_dump()}


@router.post("/reset")
def reset_agent_context(request: Request, body: AgentContextReset | None = None):
    agent_context_service.reset(body.project_id if body else None)
    request.app.state.agent_context = agent_context_service
    return {"status": "ok"}
