from typing import Any, Dict

from fastapi import APIRouter, HTTPException

from database.audit import log_action
from database.connection import get_db
from database.project_service import get_current_user, list_trash_items, restore_trash_item

router = APIRouter(prefix="/projects", tags=["project-trash"])


@router.get("/trash")
async def get_trash() -> Dict[str, Any]:
    try:
        return {"status": "success", "items": list_trash_items(get_db.get_connection())}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/trash/empty")
async def empty_trash() -> Dict[str, Any]:
    raise HTTPException(
        status_code=501,
        detail="Permanent purge needs project compaction; inactive rows are preserved for now.",
    )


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
        raise HTTPException(status_code=500, detail=str(e))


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
