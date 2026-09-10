"""Seed PWLS curve aliases."""
from __future__ import annotations

import os

from .paths import json_path, resolve_file
from .utils import norm, populated

FALLBACK_CURVE_ALIASES = [
    ("RHOZ", 440, "bulk density", "mass per volume", "Standard Resolution Formation Density"),
    ("GR", None, "gamma ray", "api gamma ray", "Gamma Ray"),
]


def seed_curve_aliases(conn) -> None:
    if populated(conn, "pwls_curve_aliases", 1000):
        return
    path = resolve_file("curves.json")
    if not os.path.exists(path):
        for mnemonic, company_code, property_name, quantity_name, description in FALLBACK_CURVE_ALIASES:
            conn.execute(
                """
                INSERT INTO pwls_curve_aliases (
                    mnemonic, mnemonic_norm, company_code,
                    property_name, quantity_name, description
                ) VALUES (?, ?, ?, ?, ?, ?)
                """,
                [mnemonic, norm(mnemonic), company_code, property_name, quantity_name, description],
            )
        return
    conn.execute(
        f"""
        INSERT INTO pwls_curve_aliases (
            mnemonic, mnemonic_norm, company_code,
            property_name, quantity_name, description
        )
        SELECT mnemonic,
               regexp_replace(lower(mnemonic), '[^a-z0-9]+', '', 'g'),
               companyCode,
               property,
               quantity,
               description
        FROM read_json_auto('{json_path("curves.json")}')
        """
    )
