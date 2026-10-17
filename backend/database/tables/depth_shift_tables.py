"""Depth shift tables (reusable anchor sets) for depth alignment."""

from __future__ import annotations


def create_depth_shift_tables(conn) -> None:
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS depth_shift_tables (
            table_id TEXT PRIMARY KEY,
            well_id TEXT,
            table_name TEXT NOT NULL,
            anchors_json TEXT NOT NULL,
            created_by TEXT,
            created_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            is_active BOOLEAN DEFAULT TRUE
        )
        """
    )
