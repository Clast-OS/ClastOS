import os
import uuid
import shutil
import hashlib
import json
from datetime import datetime
from typing import Dict, Any, Optional, List
from database.connection import get_db

def detect_file_type(file_path: str) -> str:
    """
    Detect file type by reading signatures in the first 500 bytes.
    """
    try:
        with open(file_path, 'rb') as f:
            header = f.read(500)
            
        # las: starts with "~V" or "~W" in first 100 bytes
        if b'~V' in header[:100] or b'~W' in header[:100]:
            return 'las'
            
        # dlis: binary signature 0x20 0x00 in first bytes
        if len(header) >= 2 and header[0] == 0x20 and header[1] == 0x00:
            return 'dlis'
            
        # pdf: starts with "%PDF"
        if header.startswith(b'%PDF'):
            return 'pdf'
            
        # excel (xlsx) or ZIP: ZIP signature PK\x03\x04
        if header.startswith(b'PK\x03\x04'):
            # In a real app we might peek deeper to distinguish xlsx from other ZIPs
            return 'excel'
            
        # excel (xls legacy): OLE signature
        if header.startswith(b'\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1'):
            return 'excel'
            
        # witsml: XML with "WITSML" in first 500 bytes
        if b'WITSML' in header:
            return 'witsml'
            
        # ascii: check if printable text
        try:
            header.decode('utf-8')
            return 'ascii'
        except UnicodeDecodeError:
            pass
            
        return 'other'
    except Exception:
        return 'other'

def compute_sha256(file_path: str) -> str:
    """Compute SHA-256 hash of a file."""
    sha256_hash = hashlib.sha256()
    with open(file_path, "rb") as f:
        # Read in 64kb chunks
        for byte_block in iter(lambda: f.read(65536), b""):
            sha256_hash.update(byte_block)
    return sha256_hash.hexdigest()

def store_file(project_path: str, source_path: str, user_id: str = "SYSTEM", well_id: Optional[str] = None) -> Dict[str, Any]:
    """
    Copies source file to vault, verifies checksum, and records in DB.
    Returns the vault_files record.
    """
    if not os.path.exists(source_path):
        raise FileNotFoundError(f"Source file not found: {source_path}")

    vault_dir = os.path.join(project_path, 'vault')
    os.makedirs(vault_dir, exist_ok=True)

    file_id = str(uuid.uuid4())
    _, ext = os.path.splitext(source_path)
    vault_filename = f"{file_id}{ext}"
    vault_path = os.path.join(vault_dir, vault_filename)

    # 1. Copy file byte-for-byte
    shutil.copy2(source_path, vault_path)

    # 2. Verify checksum
    source_hash = compute_sha256(source_path)
    vault_hash = compute_sha256(vault_path)

    if source_hash != vault_hash:
        os.remove(vault_path)
        raise IOError("Checksum mismatch after vault copy")

    # 3. Detect file type
    file_type = detect_file_type(vault_path)
    file_size = os.path.getsize(vault_path)

    # 4. Record in database
    conn = get_db.get_connection()
    now = datetime.now()
    
    conn.execute("""
        INSERT INTO vault_files (
            file_id, well_id, file_name, file_path, file_type, 
            file_size_bytes, checksum_sha256, date_loaded, 
            loaded_by, source_system, is_verified, last_verified
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, [
        file_id, well_id, os.path.basename(source_path), 
        os.path.join('vault', vault_filename), file_type, 
        file_size, vault_hash, now, user_id, 'manual_upload', True, now
    ])

    # Fetch and return the record
    row = conn.execute("SELECT * FROM vault_files WHERE file_id = ?", [file_id]).fetchone()
    cols = [desc[0] for desc in conn.description]
    return dict(zip(cols, row))

def verify_file(project_path: str, file_id: str) -> bool:
    """Re-verify checksum of a vaulted file."""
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
    
    conn.execute("""
        UPDATE vault_files 
        SET is_verified = ?, last_verified = ?
        WHERE file_id = ?
    """, [matches, datetime.now(), file_id])
    
    return matches

def get_file_path(project_path: str, identifier: str) -> str:
    """Get absolute path to a vaulted file by ID or relative path."""
    conn = get_db.get_connection()
    record = conn.execute("SELECT file_path FROM vault_files WHERE file_id = ? OR file_path = ?", [identifier, identifier]).fetchone()
    if not record:
        raise ValueError(f"File identifier {identifier} not found in vault_files")
    
    abs_path = os.path.join(project_path, record[0])
    if not os.path.exists(abs_path):
        raise FileNotFoundError(f"Vault file missing at: {abs_path}")
        
    return abs_path

def list_vault_files() -> List[Dict[str, Any]]:
    """List all files in the current project's vault."""
    conn = get_db.get_connection()
    rows = conn.execute("SELECT * FROM vault_files ORDER BY date_loaded DESC").fetchall()
    cols = [desc[0] for desc in conn.description]
    return [dict(zip(cols, row)) for row in rows]
