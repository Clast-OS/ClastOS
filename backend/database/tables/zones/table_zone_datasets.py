"""Zone datasets table definition."""


def create_zone_datasets_table(conn) -> None:
    """Create the zone_datasets table and indexes."""
    # Explicit existence guard: DuckDB 1.4.4 crashes on CREATE TABLE IF NOT EXISTS
    # when the statement contains cross-column table-level CHECK constraints and the
    # table already exists.  The cross-column checks have been removed entirely
    # (enforced at the service layer instead); this guard is kept as belt-and-braces.
    table_exists = conn.execute(
        "SELECT 1 FROM information_schema.tables WHERE table_schema = 'main' AND table_name = 'zone_datasets'"
    ).fetchone()
    if not table_exists:
        conn.execute("""
            CREATE TABLE zone_datasets (
                id TEXT PRIMARY KEY,
                well_id TEXT NOT NULL,
                name TEXT NOT NULL,
                kind TEXT NOT NULL DEFAULT 'custom'
                    CHECK (kind IN ('working', 'geology', 'completion', 'custom', 'zonation')),
                envelope_top_md DOUBLE NOT NULL,
                envelope_base_md DOUBLE NOT NULL,
                description TEXT,
                color_palette TEXT,
                created_at TIMESTAMP NOT NULL,
                updated_at TIMESTAMP NOT NULL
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
