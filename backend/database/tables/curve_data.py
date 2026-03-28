"""Curve data tables."""


def create_curve_data_table(conn):
    """Create curve_data table for numeric curve values."""
    conn.execute("""
    CREATE TABLE IF NOT EXISTS curve_data (
        curve_id TEXT NOT NULL REFERENCES curves(curve_id),
        depth DOUBLE NOT NULL,
        depth_original DOUBLE NOT NULL,
        value DOUBLE,
        value_original DOUBLE,
        unit_original TEXT NOT NULL,
        quality_flag INTEGER NOT NULL,
        PRIMARY KEY (curve_id, depth)
    )
    """)


def create_text_curve_data_table(conn):
    """Create text_curve_data table for text-based logs."""
    conn.execute("""
    CREATE TABLE IF NOT EXISTS text_curve_data (
        curve_id TEXT NOT NULL REFERENCES curves(curve_id),
        depth DOUBLE NOT NULL,
        value TEXT,
        quality_flag INTEGER DEFAULT 0,
        PRIMARY KEY (curve_id, depth)
    )
    """)


def create_depth_gaps_table(conn):
    """Create depth_gaps table for tracking data gaps."""
    conn.execute("""
        CREATE TABLE IF NOT EXISTS depth_gaps (
            gap_id TEXT PRIMARY KEY,
            curve_id TEXT NOT NULL REFERENCES curves(curve_id),
            depth_from DOUBLE NOT NULL,
            depth_to DOUBLE NOT NULL,
            gap_type TEXT NOT NULL,
            detected_on_load BOOLEAN NOT NULL DEFAULT TRUE,
            notes TEXT
        )
    """)
