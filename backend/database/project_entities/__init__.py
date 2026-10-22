"""Well, dataset, and curve operations."""
from typing import List, Dict, Any
import duckdb

from .current_user import get_current_user, get_project_id_and_name
from .delete_curve import hard_delete_curve
from .delete_dataset import hard_delete_dataset
from .trash import list_trash_items
from .trash_purge import TrashPurgeBlockedError, purge_trash
from .trash_restore import restore_trash_item


def soft_delete_well(conn: duckdb.DuckDBPyConnection, well_id: str) -> str:
    """Soft-delete a well. Returns well name."""
    existing = conn.execute("SELECT well_name FROM wells WHERE well_id = ? AND is_active = TRUE", [well_id]).fetchone()
    if not existing:
        raise FileNotFoundError("Well not found")
    conn.execute("UPDATE wells SET is_active = FALSE WHERE well_id = ? AND is_active = TRUE", [well_id])
    return existing[0]


def delete_text_curve_row(conn: duckdb.DuckDBPyConnection, curve_id: str, depth: float) -> int:
    """Delete a single text curve data row."""
    return conn.execute("DELETE FROM text_curve_data WHERE curve_id = ? AND depth = ?", [curve_id, depth]).rowcount


def get_text_curve_rows(conn: duckdb.DuckDBPyConnection, curve_id: str) -> List[Dict[str, Any]]:
    """Get all text curve data rows for a curve."""
    rows = conn.execute("SELECT depth, value FROM text_curve_data WHERE curve_id = ? ORDER BY depth", [curve_id]).fetchall()
    return [{"depth": r[0], "value": r[1]} for r in rows]
