from typing import Any, Dict

from api.errors import server_error
from fastapi import APIRouter, HTTPException

from database.audit import log_action
from database.connection import get_db
from database.project_service import (
    get_current_user, list_trash_items, purge_trash, restore_trash_item, TrashPurgeBlockedError,
)

router = APIRouter(prefix="/projects", tags=["project-trash"])


@router.get("/trash")
async def get_trash() -> Dict[str, Any]:
    try:
        return {"status": "success", "items": list_trash_items(get_db.get_connection())}
    except Exception as e:
        raise server_error(e) from e


@router.post("/trash/empty")
async def empty_trash() -> Dict[str, Any]:
    """Permanently purge all soft-deleted wells, datasets, curves, and data."""
    try:
        conn = get_db.get_connection()
        purged = purge_trash(conn)
        _log_purge(conn, purged)
        return {"status": "success", "purged": purged}
    except TrashPurgeBlockedError as e:
        raise HTTPException(status_code=409, detail=str(e)) from e
    except Exception as e:
        raise server_error(e) from e


@router.post("/trash/{item_type}/{item_id}/restore")
async def restore_item(item_type: str, item_id: str) -> Dict[str, Any]:
    try:
        conn = get_db.get_connection()
        name = restore_trash_item(conn, item_type, item_id)
        _log_restore(conn, item_type, item_id, name)
        return {"status": "success", "type": item_type, "id": item_id, "name": name}
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Trash item not found")
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise server_error(e) from e


def _log_restore(conn: Any, item_type: str, item_id: str, name: str) -> None:
    user = get_current_user(conn)
    if not user:
        return
    log_action(
        conn,
        user_id=user[0],
        username=user[1],
        action_type="restore",
        object_type=item_type,
        object_id=item_id,
        object_name=name,
        description=f"Restored {item_type} from trash: {name}",
    )


def _log_purge(conn: Any, purged: Dict[str, Any]) -> None:
    user = get_current_user(conn)
    if not user:
        return
    log_action(
        conn,
        user_id=user[0],
        username=user[1],
        action_type="purge",
        object_type="trash",
        object_id="trash",
        object_name="trash",
        description=(
            f"Emptied trash: purged {purged.get('wells', 0)} wells,"
            f" {purged.get('datasets', 0)} datasets,"
            f" {purged.get('curves', 0)} curves,"
            f" {purged.get('data_rows', 0)} data rows;"
            f" retained {purged.get('retained', {})}"
        ),
    )
