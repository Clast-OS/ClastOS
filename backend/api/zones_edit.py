"""Zone edit, undo, and journal routes."""
from fastapi import APIRouter, HTTPException, Query
from database.connection import get_db
from services.zones import apply_ops, audit_zone, get_journal, undo_last, ZoneOpError
from api.zones_models import EditOpsBody

router = APIRouter(prefix="/zones/datasets", tags=["zones"])


def _conn():
    return get_db.get_connection()


@router.post("/{dataset_id}/edit")
def edit(dataset_id: str, body: EditOpsBody):
    try:
        result = apply_ops(_conn(), dataset_id, body.ops, body.base_seq, body.actor)
        audit_zone(_conn(), "edit", dataset_id,
                   description=f"Applied {len(body.ops)} zone op(s), seq {result.get('new_seq')}")
        return result
    except ZoneOpError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.post("/{dataset_id}/undo")
def undo(dataset_id: str, actor: str = Query(default=None)):
    try:
        result = undo_last(_conn(), dataset_id, actor)
        audit_zone(_conn(), "undo", dataset_id, description=f"Undid last zone edit on {dataset_id}")
        return result
    except ZoneOpError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.get("/{dataset_id}/journal")
def journal(dataset_id: str, limit: int = Query(default=50), offset: int = Query(default=0)):
    try:
        return get_journal(_conn(), dataset_id, limit, offset)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
