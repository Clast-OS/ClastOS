"""Layer 6.6 — dataset validation against curve_health_defaults.

Given a parsed body + per-column mapping, walks the rows and counts
out-of-range values per measurement using the seeded sanity bounds in
`curve_health_defaults` (with optional `field_curve_health_overrides`).

The result feeds two things:
  1. The ImportWizard preview shows a per-column count of suspect values
     before commit, so the user can fix obvious unit mistakes.
  2. The commit endpoint stamps `quality_flag='suspect'` on rows with
     >0 out-of-range typed-slot values.

Pure module — no FastAPI imports.
"""
from __future__ import annotations

from typing import Any, Dict, Iterable, List, Optional, Tuple


def _bounds_for(
    conn, measurement: str, field_id: Optional[str] = None
) -> Optional[Tuple[float, float]]:
    if field_id:
        row = conn.execute(
            """
            SELECT min_value, max_value
              FROM field_curve_health_overrides
             WHERE field_id = ? AND measurement = ?
             LIMIT 1
            """,
            [field_id, measurement],
        ).fetchone()
        if row and (row[0] is not None or row[1] is not None):
            return (row[0], row[1])
    row = conn.execute(
        """
        SELECT min_value, max_value
          FROM curve_health_defaults
         WHERE measurement = ?
         LIMIT 1
        """,
        [measurement],
    ).fetchone()
    if not row:
        return None
    return (row[0], row[1])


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
