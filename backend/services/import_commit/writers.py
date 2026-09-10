from __future__ import annotations


def insert_row(conn, table: str, row: dict[str, object], allowed: set[str]) -> None:
    keep = {key: value for key, value in row.items() if key in allowed}
    names = ", ".join(keep.keys())
    placeholders = ", ".join(["?"] * len(keep))
    conn.execute(f"INSERT INTO {table} ({names}) VALUES ({placeholders})", list(keep.values()))
