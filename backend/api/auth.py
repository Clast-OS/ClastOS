from api.errors import server_error
from fastapi import APIRouter, Depends, HTTPException
from database.connection import get_db
from database.auth_service import get_or_create_user
from typing import Dict, Any

router = APIRouter(prefix="/auth", tags=["auth"])

@router.get("/current-user")
def get_current_user() -> Dict[str, Any]:
    """Retrieve or create the current user based on OS session."""
    try:
        conn = get_db.get_connection()
        user = get_or_create_user(conn)
        return user
    except Exception as e:
        raise server_error(e) from e
