"""Zone edit, undo, and journal routes."""
from api.errors import server_error
from fastapi import APIRouter, HTTPException, Query
from database.connection import get_db
from services.zones import apply_ops, audit_zone, get_journal, undo_last, ZoneOpError
from api.zones_models import EditOpsBody

router = APIRouter(prefix="/zones/datasets", tags=["zones"])


@router.post("/{dataset_id}/edit")
def edit(dataset_id: str, body: EditOpsBody):
    try:
        with get_db.locked_connection() as conn:
            result = apply_ops(conn, dataset_id, body.ops, body.base_seq, body.actor)
            audit_zone(conn, "edit", dataset_id,
                       description=f"Applied {len(body.ops)} zone op(s), seq {result.get('new_seq')}")
            return result
    except ZoneOpError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise server_error(exc) from exc


@router.post("/{dataset_id}/undo")
def undo(dataset_id: str, actor: str = Query(default=None)):
    try:
        with get_db.locked_connection() as conn:
            result = undo_last(conn, dataset_id, actor)
            audit_zone(conn, "undo", dataset_id, description=f"Undid last zone edit on {dataset_id}")
            return result
    except ZoneOpError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise server_error(exc) from exc


@router.get("/{dataset_id}/journal")
def journal(dataset_id: str, limit: int = Query(default=50), offset: int = Query(default=0)):
    try:
        with get_db.locked_connection() as conn:
            return get_journal(conn, dataset_id, limit, offset)
    except Exception as exc:
        raise server_error(exc) from exc
