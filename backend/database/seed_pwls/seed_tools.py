"""Seed PWLS tools."""
from __future__ import annotations

import os

from .paths import json_path, resolve_file
from .utils import populated

FALLBACK_TOOLS = [
    ("HDRS-H", 440, "HDRS", "Platform Express", "HILT Density and Rxo Sonde - H", None, "Wireline"),
]


def seed_tools(conn) -> None:
    if populated(conn, "pwls_tools", 100):
        return
    path = resolve_file("tools.json")
    if not os.path.exists(path):
        for row in FALLBACK_TOOLS:
            conn.execute(
                """
                INSERT OR REPLACE INTO pwls_tools (
                    tool_code, company_code, tool_group, marketing_name,
                    description, generic_type, logging_method
                ) VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                list(row),
            )
        return
    conn.execute(
        f"""
        INSERT OR REPLACE INTO pwls_tools (
            tool_code, company_code, tool_group, marketing_name,
            description, generic_type, logging_method
        )
        SELECT toolCode, companyCode, "group", marketingName,
               description, genericType, loggingMethod
        FROM read_json_auto('{json_path("tools.json")}')
        """
    )
