"""Bounds lookup for dataset validation."""
from __future__ import annotations

from typing import Optional, Tuple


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
