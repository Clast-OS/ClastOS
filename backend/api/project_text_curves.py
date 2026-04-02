from fastapi import APIRouter, HTTPException
from database.project_service import (
    delete_text_curve_row, get_text_curve_rows,
)
from database.connection import get_db
from typing import Dict, Any

router = APIRouter(prefix="/projects", tags=["project-items"])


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
