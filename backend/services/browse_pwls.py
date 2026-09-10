from __future__ import annotations

from typing import Any


def browse_pwls(conn: Any, parent: str | None, search: str | None, limit: int) -> dict[str, Any]:
    rows = _browse_rows(conn, parent, search, limit)
    wired = _wired_names(conn)
    items = [_build_item(conn, row, wired) for row in rows]
    return {"parent": parent, "search": search, "items": items}


def _browse_rows(conn: Any, parent: str | None, search: str | None, limit: int) -> list[Any]:
    where = ["property_name IS NOT NULL"]
    params: list[Any] = []
    where.append("(parent_name IS NULL OR parent_name = 'property')" if parent in (None, "") else "parent_name = ?")
    if parent not in (None, ""):
        params.append(parent)
    if search:
        where.append("LOWER(property_name) LIKE ?")
        params.append(f"%{search.lower()}%")
    sql = (
        "SELECT property_name, parent_name, quantity_type, base_unit, description, is_abstract "
        f"FROM pwls_properties WHERE {' AND '.join(where)} ORDER BY property_name LIMIT ?"
    )
    params.append(limit)
    try:
        return conn.execute(sql, params).fetchall()
    except Exception:
        return []


def _wired_names(conn: Any) -> set[str]:
    try:
        rows = conn.execute(
            "SELECT pwls_name FROM measurement_pwls_map WHERE pwls_name IS NOT NULL"
        ).fetchall()
    except Exception:
        return set()
    return {row[0] for row in rows}


def _build_item(conn: Any, row: Any, wired: set[str]) -> dict[str, Any]:
    name = row[0]
    try:
        child = conn.execute(
            "SELECT 1 FROM pwls_properties WHERE parent_name = ? LIMIT 1", [name]
        ).fetchone()
    except Exception:
        child = None
    return {
        "name": name,
        "parent": row[1],
        "quantity": row[2],
        "base_unit": row[3],
        "description": row[4],
        "is_abstract": bool(row[5]),
        "wired": name in wired,
        "has_children": bool(child),
    }
