from __future__ import annotations

from database.connection import get_db


def run_locked(fn, *args, **kwargs):
    with get_db.locked_connection() as _:
        return fn(get_db.get_connection(), *args, **kwargs)


def table_columns(conn, table: str) -> set[str]:
    rows = conn.execute(f"PRAGMA table_info('{table}')").fetchall()
    return {row[1] for row in rows}
