from __future__ import annotations

from services.dataset_validation import validate_rows

from .datasets import ensure_dataset
from .db import run_locked
from .fingerprints import find_duplicate, upsert_fingerprint
from .hashes import content_hash, structural_hash
from .mappings import mapping_by_col, measurement_refs_json
from .typed_commit import commit_typed_rows


def commit_import_response(req, table, slots, extra_table) -> dict[str, object]:
    return run_locked(lambda conn: _commit_import(conn, req, table, slots, extra_table))


def _commit_import(conn, req, table, slots, extra_table) -> dict[str, object]:
    s_hash = structural_hash(req.columns)
    c_hash = content_hash(req.rows)
    if not req.force:
        duplicate = find_duplicate(conn, s_hash, c_hash)
        if duplicate:
            return duplicate
    # Atomic commit: dataset + rows + fingerprint all land together or not
    # at all. Previously a mid-commit failure left partial state behind.
    conn.execute("BEGIN")
    try:
        dataset_id = ensure_dataset(conn, req)
        mapping = mapping_by_col(req.mapping)
        report = validate_rows(conn, req.columns, mapping, req.rows)
        stats = commit_typed_rows(conn, table, slots, extra_table, req.columns, mapping, req.rows, dataset_id, req.well_id, measurement_refs_json(req.mapping), report.get("row_flags"))
        upsert_fingerprint(conn, s_hash, c_hash, req.dataset_type, req.columns, req.mapping, req.lab_vendor)
    except Exception:
        conn.execute("ROLLBACK")
        raise
    conn.execute("COMMIT")
    return {
        "dataset_id": dataset_id,
        "dataset_type": req.dataset_type,
        "table": table,
        "typed_rows": stats["typed_rows"],
        "sidecar_values": stats["sidecar_values"],
        "suspect_rows": int(report.get("suspect_rows") or 0),
        "fingerprint": {"structural_hash": s_hash, "content_hash": c_hash},
    }
