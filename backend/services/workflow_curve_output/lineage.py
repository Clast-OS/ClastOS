"""Curve name resolution and lineage tracking for workflow output."""
from __future__ import annotations


def resolve_curve_name(conn, dataset_id: str, config: dict, output_config: dict) -> str:
    base_name = f'{config.get("curveName") or "Vsh_GR"}{output_config.get("suffix") or ""}'
    if not _active_curve(conn, dataset_id, base_name) or output_config.get("on_conflict") == "overwrite":
        return base_name
    index = 2
    while True:
        candidate = f"{base_name}_{index}"
        if not _active_curve(conn, dataset_id, candidate):
            return candidate
        index += 1


def resolve_curve_lineage(conn, dataset_id: str, curve_name: str, output_config: dict) -> tuple[str | None, int]:
    row = _active_curve(conn, dataset_id, curve_name)
    if not row:
        return None, 1
    if output_config.get("on_conflict") == "overwrite":
        conn.execute("UPDATE curves SET is_active = FALSE WHERE curve_id = ?", [row[0]])
    return row[0], int(row[1] or 1) + 1


def _active_curve(conn, dataset_id: str, curve_name: str):
    return conn.execute(
        "SELECT curve_id, version_number FROM curves WHERE dataset_id = ? AND UPPER(curve_name) = UPPER(?) "
        "AND is_active = TRUE ORDER BY version_number DESC, date_loaded DESC LIMIT 1",
        [dataset_id, curve_name],
    ).fetchone()
