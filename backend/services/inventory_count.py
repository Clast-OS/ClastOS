from __future__ import annotations

from typing import Any


def inventory_count(conn: Any, sql: str, params: list[Any] | None = None) -> int:
    try:
        row = conn.execute(sql, params or []).fetchone()
    except Exception:
        return 0
    return int(row[0]) if row and row[0] is not None else 0
