"""Dataset validation against curve_health_defaults."""
from __future__ import annotations

from typing import Any, Dict, List, Optional

from .bounds import _bounds_for


def validate_rows(
    conn,
    columns: List[str],
    mapping_by_col: Dict[str, Any],
    rows: List[Dict[str, Any]],
    field_id: Optional[str] = None,
) -> Dict[str, Any]:
    """Return per-column suspect counts + a row-level suspect mask."""
    per_column: Dict[str, Dict[str, Any]] = {}
    row_flags = [False] * len(rows)

    for col in columns:
        ref = mapping_by_col.get(col)
        measurement = getattr(ref, "measurement", None) or (
            ref.get("measurement") if isinstance(ref, dict) else None
        )
        bounds = _bounds_for(conn, measurement, field_id) if measurement else None
        suspect_count = 0
        null_count = 0
        for idx, row in enumerate(rows):
            v = row.get(col)
            if v in (None, ""):
                null_count += 1
                continue
            if not bounds:
                continue
            lo, hi = bounds
            try:
                fv = float(v)
            except Exception:
                continue
            if (lo is not None and fv < lo) or (hi is not None and fv > hi):
                suspect_count += 1
                row_flags[idx] = True
        per_column[col] = {
            "measurement": measurement,
            "bounds": bounds,
            "suspect_count": suspect_count,
            "null_count": null_count,
            "total": len(rows),
        }

    return {
        "per_column": per_column,
        "row_flags": row_flags,
        "suspect_rows": sum(1 for f in row_flags if f),
    }
