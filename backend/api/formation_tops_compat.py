"""Compatibility endpoints for legacy formation tops API."""
from fastapi import APIRouter, HTTPException
from typing import Dict, Any

router = APIRouter(prefix="/formation-tops", tags=["formation_tops_compat"])


@router.get("/{well_id}")
async def get_formation_tops(well_id: str) -> Dict[str, Any]:
    """Compatibility endpoint: get formation tops from new dataset model."""
    try:
        from database.connection import get_db
        conn = get_db.get_connection()
        rows = conn.execute("""
            SELECT tcd.depth, tcd.value
            FROM text_curve_data tcd
            JOIN curves c ON tcd.curve_id = c.curve_id
            JOIN datasets d ON c.dataset_id = d.dataset_id
            WHERE d.well_id = ?
            AND d.dataset_type = 'formation_tops'
            AND c.curve_name = 'TOPS'
            ORDER BY tcd.depth ASC
        """, [well_id]).fetchall()
        return {
            "formation_tops": [
                {"depth": r[0], "formation_name": r[1]}
                for r in rows
            ]
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
