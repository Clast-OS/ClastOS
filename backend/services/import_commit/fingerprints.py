from __future__ import annotations

import json
import uuid


def find_duplicate(conn, s_hash: str, c_hash: str):
    row = conn.execute(
        "SELECT id, dataset_type, import_count, last_used FROM file_fingerprints WHERE structural_hash = ? AND content_hash = ?",
        [s_hash, c_hash],
    ).fetchone()
    if not row:
        return None
    return {
        "duplicate": True,
        "fingerprint_id": row[0],
        "dataset_type": row[1],
        "import_count": int(row[2] or 0),
        "last_used": str(row[3]) if row[3] is not None else None,
    }


def lookup_fingerprint(conn, s_hash: str) -> dict[str, object]:
    row = conn.execute(
        "SELECT dataset_type, column_mapping, import_count FROM file_fingerprints WHERE structural_hash = ?",
        [s_hash],
    ).fetchone()
    if not row:
        return {"hit": False, "structural_hash": s_hash}
    payload = json.loads(row[1]) if row[1] else {}
    return {
        "hit": True,
        "structural_hash": s_hash,
        "dataset_type": row[0],
        "stored_mapping": payload.get("mapping") or [],
        "import_count": int(row[2] or 0),
    }


def upsert_fingerprint(conn, s_hash, c_hash, dataset_type, columns, mapping, lab_vendor=None):
    payload = json.dumps({
        "columns": columns,
        "mapping": [item.model_dump() for item in mapping],
        "lab_vendor": lab_vendor,
    })
    row = conn.execute(
        "SELECT id FROM file_fingerprints WHERE structural_hash = ?",
        [s_hash],
    ).fetchone()
    if row:
        conn.execute(
            "UPDATE file_fingerprints SET content_hash = ?, import_count = COALESCE(import_count, 0) + 1, last_used = CURRENT_TIMESTAMP, dataset_type = ?, column_mapping = ? WHERE id = ?",
            [c_hash, dataset_type, payload, row[0]],
        )
        return
    conn.execute(
        "INSERT INTO file_fingerprints (id, structural_hash, content_hash, dataset_type, column_mapping, import_count, last_used) VALUES (?, ?, ?, ?, ?, 1, CURRENT_TIMESTAMP)",
        [str(uuid.uuid4()), s_hash, c_hash, dataset_type, payload],
    )
