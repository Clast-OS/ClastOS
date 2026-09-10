from __future__ import annotations


def zones_by_name(conn, name: str | None) -> dict[str, list[dict]]:
    if not name:
        return {}
    rows = conn.execute(
        "SELECT zs.id, zs.zone_name, zs.top_md, zs.base_md, zd.well_id "
        "FROM zone_datasets zd JOIN zone_slots zs ON zs.dataset_id = zd.id "
        "WHERE UPPER(zd.name) = UPPER(?) ORDER BY zd.well_id, zs.ord",
        [name],
    ).fetchall()
    result: dict[str, list[dict]] = {}
    for row in rows:
        result.setdefault(row[4], []).append({
            "zone_id": row[0],
            "zone_name": row[1],
            "top_md": row[2],
            "base_md": row[3],
        })
    return result
