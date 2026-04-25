from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from database.project_service import (
    soft_delete_well, hard_delete_dataset, hard_delete_curve,
    get_current_user, cleanup_empty_datasets,
)
from database.connection import get_db
from database.audit import log_action
from typing import Dict, Any

from .project_text_curves import router as text_curves_router

router = APIRouter(prefix="/projects", tags=["project-items"])


class RenameRequest(BaseModel):
    new_name: str


@router.patch("/wells/{well_id}/rename")
async def rename_well(well_id: str, body: RenameRequest) -> Dict[str, Any]:
    new_name = body.new_name.strip()
    if not new_name:
        raise HTTPException(status_code=400, detail="Name cannot be empty")
    if len(new_name) > 128:
        raise HTTPException(status_code=400, detail="Name too long (max 128 chars)")
    try:
        conn = get_db.get_connection()
        old_name = conn.execute("SELECT well_name FROM wells WHERE well_id = ?", [well_id]).fetchone()[0]
        conn.execute("UPDATE wells SET well_name = ? WHERE well_id = ?", [new_name, well_id])
        user = get_current_user(conn)
        if user:
            log_action(conn, user_id=user[0], username=user[1], action_type="rename",
                      object_type="well", object_id=well_id, object_name=new_name,
                      description=f"Renamed well '{old_name}' -> '{new_name}'")
        return {"status": "success", "well_id": well_id, "new_name": new_name}
    except TypeError:
        raise HTTPException(status_code=404, detail="Well not found")
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.patch("/datasets/{dataset_id}/rename")
async def rename_dataset(dataset_id: str, body: RenameRequest) -> Dict[str, Any]:
    new_name = body.new_name.strip()
    if not new_name:
        raise HTTPException(status_code=400, detail="Name cannot be empty")
    if len(new_name) > 128:
        raise HTTPException(status_code=400, detail="Name too long (max 128 chars)")
    try:
        conn = get_db.get_connection()
        old_name = conn.execute("SELECT dataset_name FROM datasets WHERE dataset_id = ?", [dataset_id]).fetchone()[0]
        conn.execute("UPDATE datasets SET dataset_name = ? WHERE dataset_id = ?", [new_name, dataset_id])
        user = get_current_user(conn)
        if user:
            log_action(conn, user_id=user[0], username=user[1], action_type="rename",
                      object_type="dataset", object_id=dataset_id, object_name=new_name,
                      description=f"Renamed dataset '{old_name}' -> '{new_name}'")
        return {"status": "success", "dataset_id": dataset_id, "new_name": new_name}
    except TypeError:
        raise HTTPException(status_code=404, detail="Dataset not found")
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.patch("/curves/{curve_id}/rename")
async def rename_curve(curve_id: str, body: RenameRequest) -> Dict[str, Any]:
    new_name = body.new_name.strip()
    if not new_name:
        raise HTTPException(status_code=400, detail="Name cannot be empty")
    if len(new_name) > 128:
        raise HTTPException(status_code=400, detail="Name too long (max 128 chars)")
    try:
        conn = get_db.get_connection()
        old_name = conn.execute("SELECT curve_name FROM curves WHERE curve_id = ?", [curve_id]).fetchone()[0]
        conn.execute("UPDATE curves SET curve_name = ?, curve_name_original = ? WHERE curve_id = ?", [new_name, new_name, curve_id])
        user = get_current_user(conn)
        if user:
            log_action(conn, user_id=user[0], username=user[1], action_type="rename",
                      object_type="curve", object_id=curve_id, object_name=new_name,
                      description=f"Renamed curve '{old_name}' -> '{new_name}'")
        return {"status": "success", "curve_id": curve_id, "new_name": new_name}
    except TypeError:
        raise HTTPException(status_code=404, detail="Curve not found")
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.patch("/zone-datasets/{dataset_id}/rename")
async def rename_zone_dataset(dataset_id: str, body: RenameRequest) -> Dict[str, Any]:
    new_name = body.new_name.strip()
    if not new_name:
        raise HTTPException(status_code=400, detail="Name cannot be empty")
    if len(new_name) > 128:
        raise HTTPException(status_code=400, detail="Name too long (max 128 chars)")
    try:
        conn = get_db.get_connection()
        old_name = conn.execute("SELECT name FROM zone_datasets WHERE id = ?", [dataset_id]).fetchone()[0]
        conn.execute("UPDATE zone_datasets SET name = ? WHERE id = ?", [new_name, dataset_id])
        user = get_current_user(conn)
        if user:
            log_action(conn, user_id=user[0], username=user[1], action_type="rename",
                      object_type="zone_dataset", object_id=dataset_id, object_name=new_name,
                      description=f"Renamed zone dataset '{old_name}' -> '{new_name}'")
        return {"status": "success", "dataset_id": dataset_id, "new_name": new_name}
    except TypeError:
        raise HTTPException(status_code=404, detail="Zone dataset not found")
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/admin/cleanup-empty-curves")
async def admin_cleanup_empty_curves() -> Dict[str, Any]:
    try:
        cleanup_empty_datasets(get_db.get_connection())
        return {"status": "success"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/wells/{well_id}")
async def delete_well(well_id: str) -> Dict[str, Any]:
    try:
        conn = get_db.get_connection()
        name = soft_delete_well(conn, well_id)
        user = get_current_user(conn)
        if user:
            log_action(conn, user_id=user[0], username=user[1], action_type="delete",
                      object_type="well", object_id=well_id, object_name=name,
                      description=f"Soft-deleted well: {name}")
        return {"status": "success", "well_id": well_id}
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Well not found")
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/datasets/{dataset_id}")
async def delete_dataset(dataset_id: str) -> Dict[str, Any]:
    try:
        conn = get_db.get_connection()
        name = hard_delete_dataset(conn, dataset_id)
        user = get_current_user(conn)
        if user:
            log_action(conn, user_id=user[0], username=user[1], action_type="delete",
                     object_type="dataset", object_id=dataset_id, object_name=name,
                     description=f"Hard-deleted dataset: {name}")
        return {"status": "success", "dataset_id": dataset_id}
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Dataset not found")
    except Exception as e:
        err_str = str(e)
        if "FOREIGN KEY" in err_str.upper() or "constraint" in err_str.lower():
            raise HTTPException(status_code=500, detail=f"Cannot delete: other data references this dataset. {err_str}")
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/curves/{curve_id}")
async def delete_curve(curve_id: str) -> Dict[str, Any]:
    try:
        conn = get_db.get_connection()
        name = hard_delete_curve(conn, curve_id)
        user = get_current_user(conn)
        if user:
            log_action(conn, user_id=user[0], username=user[1], action_type="delete",
                     object_type="curve", object_id=curve_id, object_name=name,
                     description=f"Hard-deleted curve: {name}")
        return {"status": "success", "curve_id": curve_id}
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Curve not found")
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
