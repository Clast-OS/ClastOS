from __future__ import annotations

from typing import Any, Callable

from database.connection import get_db


def run_locked_db(fn: Callable[..., Any], *args: Any) -> Any:
    with get_db.locked_connection() as _:
        return fn(get_db.get_connection(), *args)
