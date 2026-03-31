"""Well creation for LAS commit operations."""
import uuid
from typing import Dict, Any


def create_well(conn, well_meta: Dict[str, Any], project_id: str, user_id: str) -> str:
    """Insert a new well record and return its ID."""
    well_id = str(uuid.uuid4())
    conn.execute(
        "INSERT INTO wells (well_id, project_id, well_name, uwi, operator, field, country, date_loaded, loaded_by) VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?)",
        (
            well_id, project_id,
            well_meta.get("WELL", "Unknown"),
            well_meta.get("UWI"),
            well_meta.get("COMP"),
            well_meta.get("FLD"),
            well_meta.get("CTRY"),
            user_id,
        ),
    )
    return well_id


def find_existing_well(conn, well_name: str, project_id: str) -> str | None:
    """Return well_id if well exists, else None."""
    row = conn.execute(
        "SELECT well_id FROM wells WHERE well_name = ? AND is_active = TRUE AND project_id = ?",
        [well_name, project_id],
    ).fetchone()
    return row[0] if row else None
