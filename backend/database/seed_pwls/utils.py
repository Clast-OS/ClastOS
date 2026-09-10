"""Shared PWLS seed helpers."""
from __future__ import annotations

import re
from typing import Optional


def norm(value: Optional[str]) -> str:
    return re.sub(r"[^a-z0-9]+", "", (value or "").lower())


def populated(conn, table: str, threshold: int = 1) -> bool:
    try:
        row = conn.execute(f"SELECT COUNT(*) FROM {table}").fetchone()
    except Exception:
        return False
    return bool(row and row[0] >= threshold)
