from __future__ import annotations

from typing import Any


def get_measurement_vocabulary(conn: Any) -> list[dict[str, Any]]:
    try:
        rows = conn.execute(
            """
            SELECT m.internal_code,
                   COALESCE(m.pwls_name, p.property_name) AS pwls_name,
                   m.pwls_guid,
                   m.canonical_unit,
                   p.description,
                   p.quantity_type
            FROM measurement_pwls_map m
            LEFT JOIN pwls_properties p ON p.property_name = m.pwls_name
            ORDER BY m.internal_code
            """
        ).fetchall()
        if rows:
            return [
                {
                    "measurement": row[0],
                    "internal_code": row[0],
                    "pwls_name": row[1],
                    "display_name": row[1] or row[0],
                    "pwls_guid": row[2],
                    "unit": row[3],
                    "description": row[4],
                    "quantity": row[5],
                    "wired": True,
                }
                for row in rows
            ]
    except Exception:
        pass
    rows = conn.execute(
        "SELECT quantity_type, property_name, base_unit FROM pwls_properties WHERE quantity_type IS NOT NULL ORDER BY property_name"
    ).fetchall()
    if not rows:
        rows = conn.execute(
            "SELECT quantity_type, display_name, unit_preferred FROM curve_display_defaults ORDER BY display_name"
        ).fetchall()
    return [
        {"measurement": row[0], "display_name": row[1], "unit": row[2], "wired": False}
        for row in rows
        if row[0]
    ]
