"""Seed PWLS companies."""
from __future__ import annotations

import os

from .paths import json_path, resolve_file
from .utils import populated

FALLBACK_COMPANIES = [(440, "Schlumberger")]


def seed_companies(conn) -> None:
    if populated(conn, "pwls_companies", 10):
        return
    path = resolve_file("companies.json")
    if not os.path.exists(path):
        for company_code, company_name in FALLBACK_COMPANIES:
            conn.execute(
                "INSERT OR REPLACE INTO pwls_companies (company_code, company_name) VALUES (?, ?)",
                [company_code, company_name],
            )
        return
    conn.execute(
        f"""
        INSERT OR REPLACE INTO pwls_companies (company_code, company_name)
        SELECT companyCode, name
        FROM read_json_auto('{json_path("companies.json")}')
        """
    )
