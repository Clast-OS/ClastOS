from fastapi import APIRouter, HTTPException

from api.scope_models import ScopeResolveRequest
from database.connection import get_db
from services.workflow_scope import resolve_scope

router = APIRouter(prefix="/scope", tags=["scope"])


@router.post("/resolve")
def post_scope_resolve(req: ScopeResolveRequest):
    try:
        with get_db.locked_connection() as conn:
            return {"wells": resolve_scope(conn, req.query)}
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
