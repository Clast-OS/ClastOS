"""Agent proposal queue table definition."""


def create_agent_proposals_table(conn) -> None:
    """Create the agent_proposals table and indexes."""
    # Same existence-guard pattern as the zone tables: DuckDB crashes on
    # CREATE TABLE IF NOT EXISTS with certain constraints when the table
    # already exists, so guard explicitly.
    table_exists = conn.execute(
        "SELECT 1 FROM information_schema.tables WHERE table_schema = 'main' AND table_name = 'agent_proposals'"
    ).fetchone()
    if not table_exists:
        conn.execute("""
            CREATE TABLE agent_proposals (
                proposal_id TEXT PRIMARY KEY,
                well_id TEXT NOT NULL,
                kind TEXT NOT NULL,
                title TEXT NOT NULL DEFAULT '',
                detail TEXT NOT NULL DEFAULT '',
                payload TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'pending',
                source TEXT NOT NULL DEFAULT 'mcp',
                created_at TIMESTAMP NOT NULL,
                decided_at TIMESTAMP,
                decision_note TEXT,
                applied_dataset_id TEXT,
                is_active BOOLEAN NOT NULL DEFAULT TRUE
            )
        """)
    conn.execute("""
        CREATE INDEX IF NOT EXISTS idx_agent_proposals_well_status
        ON agent_proposals (well_id, status)
    """)
