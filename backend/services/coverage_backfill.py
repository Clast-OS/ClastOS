"""Background coverage backfill for pre-existing curves.

New commits stamp family/valid_count/total_count synchronously (the
values are already in hand). This module fills rows that predate the
columns, in bounded batches on a daemon thread after loading, using the
established locked-connection pattern. Coverage views stay one GROUP BY
with no curve_data scan at request time.
"""
from __future__ import annotations

import logging
import threading

from database.connection import get_db
from services.curve_family import resolve_family

logger = logging.getLogger(__name__)

BATCH_DEFAULT = 2000


def backfill_missing_coverage(batch: int = BATCH_DEFAULT) -> dict:
    with get_db.locked_connection():
        conn = get_db.get_connection()
        rows = conn.execute(
            "SELECT curve_id, curve_name FROM curves"
            " WHERE is_active = TRUE AND (family IS NULL OR valid_count IS NULL)"
            " LIMIT ?",
            [batch],
        ).fetchall()
        filled = 0
        for curve_id, curve_name in rows:
            counts = conn.execute(
                "SELECT COUNT(*), SUM(CASE WHEN quality_flag != 3 THEN 1 ELSE 0 END)"
                " FROM curve_data WHERE curve_id = ?",
                [curve_id],
            ).fetchone()
            total = int(counts[0] or 0)
            valid = int(counts[1] or 0)
            conn.execute(
                "UPDATE curves SET family = ?, valid_count = ?, total_count = ?"
                " WHERE curve_id = ?",
                [resolve_family(conn, curve_name), valid, total, curve_id],
            )
            filled += 1
        remaining = conn.execute(
            "SELECT COUNT(*) FROM curves"
            " WHERE is_active = TRUE AND (family IS NULL OR valid_count IS NULL)",
        ).fetchone()[0]
    return {"filled": filled, "remaining": int(remaining or 0)}


def backfill_in_background(batch: int = BATCH_DEFAULT) -> threading.Thread:
    def _run() -> None:
        try:
            result = backfill_missing_coverage(batch)
            logger.info("Coverage backfill: %s", result)
        except Exception:
            logger.warning("Coverage backfill failed", exc_info=True)

    thread = threading.Thread(target=_run, daemon=True)
    thread.start()
    return thread
