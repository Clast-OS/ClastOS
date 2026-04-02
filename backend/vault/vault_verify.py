"""Vault file verification operations."""
import os
from datetime import datetime
from database.connection import get_db
from .vault_store import compute_sha256


def verify_file(project_path: str, file_id: str) -> bool:
    conn = get_db.get_connection()
    record = conn.execute("SELECT file_path, checksum_sha256 FROM vault_files WHERE file_id = ?", [file_id]).fetchone()
    if not record:
        raise ValueError(f"File ID {file_id} not found in vault_files")
    relative_path, stored_hash = record
    abs_path = os.path.join(project_path, relative_path)
    if not os.path.exists(abs_path):
        return False
    current_hash = compute_sha256(abs_path)
    matches = (current_hash == stored_hash)
    conn.execute("UPDATE vault_files SET is_verified = ?, last_verified = ? WHERE file_id = ?", [matches, datetime.now(), file_id])
    return matches
