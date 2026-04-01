from fastapi import APIRouter, HTTPException
from database.project_service import (
    soft_delete_well, hard_delete_dataset, hard_delete_curve,
    delete_text_curve_row, get_text_curve_rows, get_current_user, cleanup_empty_datasets,
)
from database.connection import get_db
from database.audit import log_action
from typing import Dict, Any

router = APIRouter(prefix="/projects", tags=["project-items"])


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
        log_action(conn, user_id=user[0], username=user[1], action_type="delete",
                   object_type="dataset", object_id=dataset_id, object_name=name,
                   description=f"Hard-deleted dataset: {name}")
        return {"status": "success", "dataset_id": dataset_id}
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Dataset not found")
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/curves/{curve_id}")
async def delete_curve(curve_id: str) -> Dict[str, Any]:
    try:
        conn = get_db.get_connection()
        name = hard_delete_curve(conn, curve_id)
        user = get_current_user(conn)
        log_action(conn, user_id=user[0], username=user[1], action_type="delete",
                   object_type="curve", object_id=curve_id, object_name=name,
                   description=f"Hard-deleted curve: {name}")
        return {"status": "success", "curve_id": curve_id}
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Curve not found")
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/text-curve-data/{curve_id}/{depth}")
async def delete_text_curve_data(curve_id: str, depth: float) -> Dict[str, Any]:
    try:
        conn = get_db.get_connection()
        deleted = delete_text_curve_row(conn, curve_id, depth)
        if deleted == 0:
            raise HTTPException(404, "Row not found")
        return {"deleted": deleted}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/text-curve-data/{curve_id}")
async def get_text_curve_data(curve_id: str) -> Dict[str, Any]:
    try:
        conn = get_db.get_connection()
        return {"tops": get_text_curve_rows(conn, curve_id)}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
