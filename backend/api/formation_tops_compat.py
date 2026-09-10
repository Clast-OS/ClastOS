"""Compatibility endpoints for legacy formation tops API."""
from api.errors import server_error
from fastapi import APIRouter, HTTPException
from typing import Dict, Any
from database.connection import get_db
from services.formation_tops_service import get_formation_tops_for_well

router = APIRouter(prefix="/formation-tops", tags=["formation_tops_compat"])


@router.get("/{well_id}")
def get_formation_tops(well_id: str) -> Dict[str, Any]:
    """Compatibility endpoint: get formation tops from new dataset model."""
    try:
        conn = get_db.get_connection()
        tops = get_formation_tops_for_well(conn, well_id)
        return {"formation_tops": tops}
    except Exception as e:
        raise server_error(e) from e
