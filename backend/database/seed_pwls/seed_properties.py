"""Seed PWLS properties."""
from __future__ import annotations

import os

from .paths import json_path, resolve_file
from .utils import populated

FALLBACK_PROPERTIES = [
    ("8cf38da3-e98e-4134-a186-1c6f562d6430", "bulk density", "mass per volume", None, "Bulk density", "density", 565, False),
    ("3b175b84-45f0-430c-a41e-289cda2c5d04", "gamma ray", "api gamma ray", None, "Gamma ray", "property", 100, False),
    ("00000000-0000-0000-0000-000000000001", "mercury saturation", "dimensionless", None, "Mercury saturation", "property", 200, False),
    ("00000000-0000-0000-0000-000000000002", "j-function", "dimensionless", None, "J-function", "property", 201, False),
    ("00000000-0000-0000-0000-000000000003", "klinkenberg permeability", "permeability", None, "Klinkenberg permeability", "property", 202, False),
    ("00000000-0000-0000-0000-000000000004", "air permeability", "permeability", None, "Air permeability", "property", 203, False),
    ("00000000-0000-0000-0000-000000000005", "brine permeability", "permeability", None, "Brine permeability", "property", 204, False),
    ("00000000-0000-0000-0000-000000000006", "specific permeability to brine", "permeability", None, "Specific permeability to brine", "property", 205, False),
    ("00000000-0000-0000-0000-000000000007", "porosity", "dimensionless", None, "Porosity", "property", 206, False),
    ("00000000-0000-0000-0000-000000000008", "effective porosity", "dimensionless", None, "Effective porosity", "property", 207, False),
    ("00000000-0000-0000-0000-000000000009", "water saturation", "dimensionless", None, "Water saturation", "property", 208, False),
    ("00000000-0000-0000-0000-000000000010", "temperature", "temperature", None, "Temperature", "property", 209, False),
]


def seed_properties(conn) -> None:
    if populated(conn, "pwls_properties", 100):
        return
    path = resolve_file("pwls_properties.json")
    if not os.path.exists(path):
        for row in FALLBACK_PROPERTIES:
            conn.execute(
                """
                INSERT OR REPLACE INTO pwls_properties (
                    property_id, property_name, quantity_type, base_unit,
                    description, parent_name, sort_order, is_abstract
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                list(row),
            )
        return
    conn.execute(
        f"""
        INSERT OR REPLACE INTO pwls_properties (
            property_id, property_name, quantity_type, base_unit,
            description, parent_name, sort_order, is_abstract
        )
        SELECT CAST(guid AS TEXT), name, quantity, NULL, description,
               parent, sortOrder, isAbstract
        FROM read_json_auto('{json_path("pwls_properties.json")}')
        """
    )
