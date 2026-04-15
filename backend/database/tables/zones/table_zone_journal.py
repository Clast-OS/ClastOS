"""Zone edit journal table definition."""


def create_zone_journal_table(conn) -> None:
    """Create the zone_edit_journal table and indexes."""
    conn.execute("""
        CREATE TABLE IF NOT EXISTS zone_edit_journal (
            id TEXT PRIMARY KEY,
            dataset_id TEXT NOT NULL,
            seq INTEGER NOT NULL,
            op TEXT NOT NULL,
            before_json TEXT NOT NULL,
            after_json TEXT NOT NULL,
            actor TEXT,
            created_at TIMESTAMP NOT NULL
        )
    """)
    conn.execute("""
        CREATE UNIQUE INDEX IF NOT EXISTS uix_zone_journal_dataset_seq
        ON zone_edit_journal (dataset_id, seq)
    """)
    conn.execute("""
        CREATE INDEX IF NOT EXISTS idx_zone_journal_dataset_seq_desc
        ON zone_edit_journal (dataset_id, seq DESC)
    """)
