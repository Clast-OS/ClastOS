"""Vault file listing and path resolution operations."""
import os
from typing import Dict, Any, List
from database.connection import get_db


def get_file_path(project_path: str, identifier: str) -> str:
    with get_db.locked_connection() as conn:
        # fetchall() closes the result stream. fetchone() on this connection can
        # leave it open and stall writes on another connection to the same file.
        rows = conn.execute(
            "SELECT file_path FROM vault_files WHERE file_id = ? OR file_path = ?",
            [identifier, identifier],
        ).fetchall()

    if not rows:
        raise ValueError(f"File identifier {identifier} not found in vault_files")
    abs_path = os.path.join(project_path, rows[0][0])
    if not os.path.exists(abs_path):
        raise FileNotFoundError(f"Vault file missing at: {abs_path}")
    return abs_path


def list_vault_files() -> List[Dict[str, Any]]:
    with get_db.locked_connection() as conn:
        rows = conn.execute("SELECT file_id, well_id, file_name, file_path, file_type, file_size_bytes, checksum_sha256, date_loaded, loaded_by, source_system, is_verified, last_verified, notes FROM vault_files ORDER BY date_loaded DESC").fetchall()
        cols = [desc[0] for desc in conn.description]
    return [dict(zip(cols, row)) for row in rows]
