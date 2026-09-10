"""Seed PWLS curve-to-tool mappings."""
from __future__ import annotations

import os

from .paths import json_path, resolve_file
from .utils import norm, populated

FALLBACK_CURVE_TOOL_MAP = [("RHOZ", 440, "HDRS-H")]


def seed_curve_tool_map(conn) -> None:
    if populated(conn, "pwls_curve_tool_map", 1000):
        return
    path = resolve_file("curvesByTool.json")
    if not os.path.exists(path):
        for mnemonic, company_code, tool_code in FALLBACK_CURVE_TOOL_MAP:
            conn.execute(
                """
                INSERT INTO pwls_curve_tool_map (
                    mnemonic, mnemonic_norm, company_code, tool_code
                ) VALUES (?, ?, ?, ?)
                """,
                [mnemonic, norm(mnemonic), company_code, tool_code],
            )
        return
    conn.execute(
        f"""
        INSERT INTO pwls_curve_tool_map (
            mnemonic, mnemonic_norm, company_code, tool_code
        )
        SELECT curveMnemonic,
               regexp_replace(lower(curveMnemonic), '[^a-z0-9]+', '', 'g'),
               companyCode,
               toolCode
        FROM read_json_auto('{json_path("curvesByTool.json")}')
        """
    )
