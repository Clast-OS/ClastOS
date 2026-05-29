from fastapi import APIRouter, HTTPException

import api.agent as agent_api

router = APIRouter(prefix="/agent", tags=["agent"])


def _resume_approval(approval_id: str, approved: bool) -> dict[str, str]:
    thread_id = agent_api.approval_store.get_thread_id(approval_id)
    if thread_id is None:
        raise HTTPException(
            status_code=404, detail="Approval not found or already resolved"
        )
    agent_api.approval_store.remove(approval_id)
    agent_api.resume_in_thread(thread_id, approved=approved)
    status = "approved" if approved else "rejected"
    return {"status": status, "thread_id": thread_id}


@router.post("/tool-approvals/{approval_id}")
def post_agent_approval(approval_id: str) -> dict[str, str]:
    return _resume_approval(approval_id, approved=True)


@router.post("/tool-approvals/{approval_id}/reject")
def post_agent_approval_reject(approval_id: str) -> dict[str, str]:
    return _resume_approval(approval_id, approved=False)
