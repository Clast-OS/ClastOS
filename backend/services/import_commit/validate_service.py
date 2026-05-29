from __future__ import annotations

from services.dataset_validation import validate_rows

from .db import run_locked
from .mappings import mapping_by_col


def validate_import_response(req) -> dict[str, object]:
    return run_locked(lambda conn: _validate(conn, req))


def _validate(conn, req) -> dict[str, object]:
    mapping = mapping_by_col(req.mapping)
    report = validate_rows(conn, req.columns, mapping, req.rows)
    return {
        "per_column": report["per_column"],
        "suspect_rows": report["suspect_rows"],
        "total_rows": len(req.rows),
    }
