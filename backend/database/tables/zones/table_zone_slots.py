"""Zone slots table definition."""


def create_zone_slots_table(conn) -> None:
    """Create the zone_slots table and indexes."""
    # Explicit existence guard: same DuckDB 1.4.4 crash as zone_datasets.
    # The cross-column CHECK (top_md < base_md) has been removed; the invariant
    # is enforced by the partition validator in services/zones/.
    table_exists = conn.execute(
        "SELECT 1 FROM information_schema.tables WHERE table_schema = 'main' AND table_name = 'zone_slots'"
    ).fetchone()
    if not table_exists:
        conn.execute("""
            CREATE TABLE zone_slots (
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
                updated_at TIMESTAMP NOT NULL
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
