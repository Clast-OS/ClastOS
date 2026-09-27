"""Vault file storage operations."""
import os
import uuid
import shutil
from datetime import datetime, timezone
from typing import Dict, Any, Optional
from database.connection import get_db


def compute_sha256(file_path: str) -> str:
    import hashlib
    sha256_hash = hashlib.sha256()
    with open(file_path, "rb") as f:
        for byte_block in iter(lambda: f.read(65536), b""):
            sha256_hash.update(byte_block)
    return sha256_hash.hexdigest()


def detect_file_type(file_path: str) -> str:
    try:
        with open(file_path, 'rb') as f:
            header = f.read(500)
        if b'~V' in header[:100] or b'~W' in header[:100]: return 'las'
        if len(header) >= 2 and header[0] == 0x20 and header[1] == 0x00: return 'dlis'
        if header.startswith(b'%PDF'): return 'pdf'
        if header.startswith(b'PK\x03\x04'): return 'excel'
        if header.startswith(b'\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1'): return 'excel'
        if b'WITSML' in header: return 'witsml'
        try:
            header.decode('utf-8')
            return 'ascii'
        except UnicodeDecodeError:
            pass
        return 'other'
    except Exception:
        return 'other'


def store_file(project_path: str, source_path: str, user_id: str = "SYSTEM", well_id: Optional[str] = None) -> Dict[str, Any]:
    if not os.path.exists(source_path):
        raise FileNotFoundError(f"Source file not found: {source_path}")
    vault_dir = os.path.join(project_path, 'vault')
    os.makedirs(vault_dir, exist_ok=True)
    file_id = str(uuid.uuid4())
    _, ext = os.path.splitext(source_path)
    vault_filename = f"{file_id}{ext}"
    vault_path = os.path.join(vault_dir, vault_filename)
    shutil.copy2(source_path, vault_path)
    source_hash = compute_sha256(source_path)
    vault_hash = compute_sha256(vault_path)
    if source_hash != vault_hash:
        os.remove(vault_path)
        raise IOError("Checksum mismatch after vault copy")
    file_type = detect_file_type(vault_path)
    file_size = os.path.getsize(vault_path)
    conn = get_db.get_connection()
    now = datetime.now(timezone.utc)
    project_id = _resolve_project_id(conn, well_id)
    conn.execute("INSERT INTO vault_files (file_id, project_id, well_id, file_name, file_path, file_type, file_size_bytes, checksum_sha256, date_loaded, loaded_by, source_system, is_verified, last_verified) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", [file_id, project_id, well_id, os.path.basename(source_path), os.path.join('vault', vault_filename), file_type, file_size, vault_hash, now, user_id, 'manual_upload', True, now])
    row = conn.execute("SELECT file_id, project_id, well_id, file_name, file_path, file_type, file_size_bytes, checksum_sha256, date_loaded, loaded_by, source_system, is_verified, last_verified, notes FROM vault_files WHERE file_id = ?", [file_id]).fetchone()
    cols = [desc[0] for desc in conn.description]
    return dict(zip(cols, row))


def _resolve_project_id(conn: Any, well_id: Optional[str]) -> Optional[str]:
    """Project owning a new vault row: the linked well's, else the sole project."""
    if well_id is not None:
        row = conn.execute(
            "SELECT project_id FROM wells WHERE well_id = ?", [well_id]
        ).fetchone()
        if row:
            return str(row[0])
    projects = conn.execute("SELECT project_id FROM projects").fetchall()
    if len(projects) == 1:
        return str(projects[0][0])
    return None
