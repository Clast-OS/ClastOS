"""Compatibility endpoints for legacy formation tops API."""
from api.errors import server_error
from fastapi import APIRouter
from database.connection import get_db
from services.formation_tops_service import get_formation_tops_for_well

router = APIRouter(prefix="/formation-tops", tags=["formation_tops_compat"])


@router.get("/{well_id}")
def get_formation_tops(well_id: str) -> dict:
    """Compatibility endpoint: get formation tops from the dataset model."""
    try:
        with get_db.locked_connection() as conn:
            return {"formation_tops": get_formation_tops_for_well(conn, well_id)}
    except Exception as exc:
        raise server_error(exc) from exc
