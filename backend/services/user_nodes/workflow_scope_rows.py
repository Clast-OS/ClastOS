from __future__ import annotations

from .models import NodeInput


def scoped_rows(scope: dict | None) -> list[dict]:
    if not isinstance(scope, dict):
        return []
    resolved = scope.get("resolved")
    if isinstance(resolved, list):
        return [row for row in resolved if isinstance(row, dict) and row.get("curve_id")]
    return [scope] if scope.get("curve_id") else []


def matching_rows(conn, item: NodeInput, rows: list[dict], used: set[str]) -> list[dict]:
    enriched = [_enrich(conn, row) for row in rows]
    matches = [row for row in enriched if _matches(item, row)]
    available = [row for row in matches if row["curve_id"] not in used]
    return available or matches


def mark_used(rows: list[dict], used: set[str]) -> None:
    for row in rows:
        used.add(str(row["curve_id"]))


def _enrich(conn, row: dict) -> dict:
    if row.get("dataset_type") or not row.get("dataset_id"):
        return row
    found = conn.execute(
        "SELECT dataset_type FROM datasets WHERE dataset_id = ?",
        [row["dataset_id"]],
    ).fetchone()
    return {**row, "dataset_type": found[0] if found else None}


def _matches(item: NodeInput, row: dict) -> bool:
    req = item.requirements
    return (
        _one_of(row.get("dataset_type"), req.dataset_types)
        and _one_of(row.get("measurement") or row.get("quantity_type"), req.measurements)
        and _one_of(row.get("curve_name"), req.curve_names)
    )


def _one_of(value: object, options: list[str]) -> bool:
    if not options:
        return True
    return str(value or "").lower() in {item.lower() for item in options}
