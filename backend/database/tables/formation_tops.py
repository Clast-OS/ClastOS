"""Formation tops table."""


def create_formation_tops_table(conn):
    """Create formation_tops table."""
    conn.execute("""
        CREATE TABLE IF NOT EXISTS formation_tops (
            top_id TEXT PRIMARY KEY,
            well_id TEXT NOT NULL REFERENCES wells(well_id),
            formation_name TEXT NOT NULL,
            top_depth_md DOUBLE NOT NULL,
            top_depth_tvd DOUBLE,
            base_depth_md DOUBLE,
            base_depth_tvd DOUBLE,
            group_name TEXT,
            age TEXT,
            lithology TEXT,
            interpreter TEXT NOT NULL REFERENCES users(user_id),
            interpretation_date DATE NOT NULL,
            confidence TEXT,
            method TEXT,
            notes TEXT,
            version_number INTEGER NOT NULL DEFAULT 1,
            is_active BOOLEAN NOT NULL DEFAULT TRUE
        )
    """)
