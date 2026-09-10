from __future__ import annotations

from typing import Any

from services.inventory_count import inventory_count


def get_project_inventory(conn: Any) -> dict[str, Any]:
    return {
        "wells": inventory_count(conn, "SELECT COUNT(*) FROM wells"),
        "datasets": inventory_count(conn, "SELECT COUNT(*) FROM datasets"),
        "curves": inventory_count(conn, "SELECT COUNT(*) FROM curves"),
        "curves_with_measurement": inventory_count(
            conn, "SELECT COUNT(*) FROM curves WHERE measurement IS NOT NULL"
        ),
        "rca_rows": inventory_count(conn, "SELECT COUNT(*) FROM rca_basic_properties"),
        "scal_relperm_rows": inventory_count(
            conn, "SELECT COUNT(*) FROM scal_relative_permeability"
        ),
        "scal_curve_rows": inventory_count(conn, "SELECT COUNT(*) FROM scal_curve_data"),
        "formation_tops": inventory_count(conn, "SELECT COUNT(*) FROM formation_tops"),
        "fields": inventory_count(conn, "SELECT COUNT(*) FROM fields"),
        "pwls_properties": inventory_count(conn, "SELECT COUNT(*) FROM pwls_properties"),
        "measurement_pwls_map": inventory_count(
            conn, "SELECT COUNT(*) FROM measurement_pwls_map"
        ),
        "lab_column_aliases": inventory_count(
            conn, "SELECT COUNT(*) FROM lab_column_aliases"
        ),
    }
