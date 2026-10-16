"""Curve name resolution and lineage tracking for workflow output."""
from __future__ import annotations


def resolve_curve_name(conn, well_id: str, dataset_id: str, config: dict, output_config: dict) -> str:
    base_name = f'{config.get("curveName") or "Vsh_GR"}{output_config.get("suffix") or ""}'
    if not _active_curve(conn, well_id, base_name, dataset_id) or output_config.get("on_conflict") == "overwrite":
        return base_name
    index = 2
    while True:
        candidate = f"{base_name}_{index}"
        if not _active_curve(conn, well_id, candidate, dataset_id):
            return candidate
        index += 1


def resolve_curve_lineage(conn, well_id: str, curve_name: str, output_config: dict) -> tuple[str | None, int, list[str]]:
    rows = _active_curves(conn, well_id, curve_name)
    if not rows:
        return None, 1, []
    replaced = [row[0] for row in rows]
    if output_config.get("on_conflict") == "overwrite":
        conn.executemany("UPDATE curves SET is_active = FALSE WHERE curve_id = ?", [(cid,) for cid in replaced])
    return rows[0][0], max(int(row[1] or 1) for row in rows) + 1, replaced


def _active_curve(conn, well_id: str, curve_name: str, dataset_id: str | None = None):
    rows = _active_curves(conn, well_id, curve_name, dataset_id)
    return rows[0] if rows else None


def _active_curves(conn, well_id: str, curve_name: str, dataset_id: str | None = None):
    sql = (
        "SELECT curve_id, version_number FROM curves WHERE well_id = ? AND UPPER(curve_name) = UPPER(?) "
        "AND is_active = TRUE"
    )
    params = [well_id, curve_name]
    if dataset_id is not None:
        sql += " AND dataset_id = ?"
        params.append(dataset_id)
    sql += " ORDER BY version_number DESC, date_loaded DESC"
    return conn.execute(sql, params).fetchall()
