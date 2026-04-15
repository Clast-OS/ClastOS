"""Zone slots table definition."""


def create_zone_slots_table(conn) -> None:
    """Create the zone_slots table and indexes."""
    conn.execute("""
        CREATE TABLE IF NOT EXISTS zone_slots (
            id TEXT PRIMARY KEY,
            dataset_id TEXT NOT NULL,
            parent_slot_id TEXT,
            ord INTEGER NOT NULL,
            top_md DOUBLE NOT NULL,
            base_md DOUBLE NOT NULL,
            zone_name TEXT,
            color TEXT,
            notes TEXT,
            created_at TIMESTAMP NOT NULL,
            updated_at TIMESTAMP NOT NULL,
            CHECK (top_md < base_md)
        )
    """)
    conn.execute("""
        CREATE INDEX IF NOT EXISTS idx_zone_slots_dataset_ord
        ON zone_slots (dataset_id, ord)
    """)
    conn.execute("""
        CREATE INDEX IF NOT EXISTS idx_zone_slots_dataset_name
        ON zone_slots (dataset_id, zone_name)
    """)
    conn.execute("""
        CREATE INDEX IF NOT EXISTS idx_zone_slots_dataset_top_md
        ON zone_slots (dataset_id, top_md)
    """)
    conn.execute("""
        CREATE INDEX IF NOT EXISTS idx_zone_slots_parent
        ON zone_slots (parent_slot_id)
    """)
