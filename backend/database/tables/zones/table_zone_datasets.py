"""Zone datasets table definition."""


def create_zone_datasets_table(conn) -> None:
    """Create the zone_datasets table and indexes."""
    conn.execute("""
        CREATE TABLE IF NOT EXISTS zone_datasets (
            id TEXT PRIMARY KEY,
            well_id TEXT NOT NULL,
            name TEXT NOT NULL,
            kind TEXT NOT NULL DEFAULT 'custom',
            envelope_top_md DOUBLE NOT NULL,
            envelope_base_md DOUBLE NOT NULL,
            description TEXT,
            color_palette TEXT,
            created_at TIMESTAMP NOT NULL,
            updated_at TIMESTAMP NOT NULL,
            CHECK (envelope_top_md < envelope_base_md),
            CHECK (kind IN (
                'working', 'geology', 'completion', 'custom', 'zonation'
            ))
        )
    """)
    conn.execute("""
        CREATE INDEX IF NOT EXISTS idx_zone_datasets_well_id
        ON zone_datasets (well_id)
    """)
    conn.execute("""
        CREATE UNIQUE INDEX IF NOT EXISTS uix_zone_datasets_well_name
        ON zone_datasets (well_id, name)
    """)
