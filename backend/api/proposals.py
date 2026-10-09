"""Agent proposal queue routes."""
from typing import Optional

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel

from api.errors import server_error
from database.connection import get_db
from services import proposals as proposal_service
from services.zones import ZoneOpError

router = APIRouter(prefix="/proposals", tags=["proposals"])


class CreateProposalBody(BaseModel):
    well_id: str
    kind: str = "zones"
    title: str = ""
    detail: str = ""
    payload: dict
    source: str = "mcp"
    project_id: Optional[str] = None


class DecideProposalBody(BaseModel):
    decision: str
    note: Optional[str] = None
    zones: Optional[list] = None
    actor: Optional[str] = None


def _translate(action: str, exc: Exception) -> HTTPException:
    if isinstance(exc, KeyError):
        return HTTPException(status_code=404, detail=str(exc))
    if isinstance(exc, (ValueError, ZoneOpError)):
        return HTTPException(status_code=422, detail=str(exc))
    return server_error(exc)


@router.post("")
def create_proposal(body: CreateProposalBody):
    try:
        with get_db.locked_connection() as conn:
            return proposal_service.create_proposal(
                conn,
                well_id=body.well_id,
                kind=body.kind,
                title=body.title,
                detail=body.detail,
                payload=body.payload,
                source=body.source or "mcp",
                project_id=body.project_id,
            )
    except Exception as exc:
        raise _translate("create proposal", exc) from exc


@router.get("/pending")
def list_pending(
    project_id: Optional[str] = Query(default=None),
    well_id: Optional[str] = Query(default=None),
):
    try:
        with get_db.locked_connection() as conn:
            return proposal_service.list_pending(
                conn, project_id=project_id, well_id=well_id
            )
    except Exception as exc:
        raise _translate("list proposals", exc) from exc


@router.get("/{proposal_id}")
def get_proposal(proposal_id: str):
    try:
        with get_db.locked_connection() as conn:
            return proposal_service.get_proposal(conn, proposal_id)
    except Exception as exc:
        raise _translate("get proposal", exc) from exc


@router.post("/{proposal_id}/decision")
def decide_proposal(proposal_id: str, body: DecideProposalBody):
    try:
        with get_db.locked_connection() as conn:
            return proposal_service.decide_proposal(
                conn,
                proposal_id,
                decision=body.decision,
                note=body.note,
                zones=body.zones,
                actor=body.actor or "app",
            )
    except Exception as exc:
        raise _translate("decide proposal", exc) from exc
