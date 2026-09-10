from __future__ import annotations

import re

from database.connection import get_db


def run_locked(fn, *args, **kwargs):
    with get_db.locked_connection() as _:
        return fn(get_db.get_connection(), *args, **kwargs)


_IDENTIFIER_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")


def table_columns(conn, table: str) -> set[str]:
    # Identifiers can't be bound parameters: reject anything that is not a
    # plain table name before interpolating. Callers pass fixed SLOT_TABLE
    # values today; this keeps a future caller from turning it into injection.
    if not _IDENTIFIER_RE.match(table):
        raise ValueError(f"Invalid table name: {table!r}")
    rows = conn.execute(f"PRAGMA table_info('{table}')").fetchall()
    return {row[1] for row in rows}
