"""Background coverage backfill for pre-existing curves.

New commits stamp family/valid_count/total_count synchronously (the
values are already in hand). This module refreshes bounded batches from
curve_data so older projects adopt the same good-sample semantics.

Threading: the background worker must NEVER use the shared get_db
connection. One DuckDB connection cannot serve concurrent queries from
multiple threads — the process aborts natively (SIGABRT) instead of
raising. The worker therefore opens a private connection to the project
file, the same pattern as sync_pwls_in_background. Callers that already
run on the owning thread (tests, lock-holding request code) may rely on
the default shared-connection path of backfill_missing_coverage.
"""
from __future__ import annotations

import logging
import threading
from typing import Any, Optional

import duckdb

from database.connection import get_db
from services.curve_family import resolve_family

logger = logging.getLogger(__name__)

BATCH_DEFAULT = 2000


def _backfill(conn: duckdb.DuckDBPyConnection, batch: int) -> dict[str, int]:
    rows = conn.execute(
        "SELECT curve_id, curve_name FROM curves"
        " WHERE is_active = TRUE"
        " LIMIT ?",
        [batch],
    ).fetchall()
    filled = 0
    for curve_id, curve_name in rows:
        counts = conn.execute(
            "SELECT COUNT(*), SUM(CASE WHEN quality_flag = 0 THEN 1 ELSE 0 END)"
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


def backfill_missing_coverage(
    batch: int = BATCH_DEFAULT,
    conn: Optional[duckdb.DuckDBPyConnection] = None,
) -> dict[str, int]:
    """Fill coverage for a bounded batch of curves.

    Pass an explicit connection when calling from any thread other than
    the shared connection's owner. With no connection given, the shared
    connection is used under its lock — only safe for same-thread callers.
    """
    if conn is not None:
        return _backfill(conn, batch)
    with get_db.locked_connection():
        return _backfill(get_db.get_connection(), batch)


def _project_db_path() -> Optional[str]:
    path: Any = getattr(get_db, "_db_path", ":memory:")
    if isinstance(path, str) and path and path != ":memory:":
        return path
    return None


def backfill_in_background(batch: int = BATCH_DEFAULT) -> threading.Thread:
    # Capture the path at spawn time: the project that triggered this
    # backfill is the one whose rows need filling, even if the user opens
    # another project before the worker runs.
    db_path = _project_db_path()

    def _run() -> None:
        if db_path is None:
            logger.info("Coverage backfill skipped: no project database open.")
            return
        conn = duckdb.connect(db_path)
        try:
            result = backfill_missing_coverage(batch=batch, conn=conn)
            logger.info("Coverage backfill: %s", result)
        except Exception:
            logger.warning("Coverage backfill failed", exc_info=True)
        finally:
            try:
                conn.close()
            except Exception:
                pass

    thread = threading.Thread(target=_run, daemon=True)
    thread.start()
    return thread
