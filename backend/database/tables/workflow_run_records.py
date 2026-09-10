def create_workflow_run_records_table(conn):
    conn.execute("""
        CREATE TABLE IF NOT EXISTS workflow_run_records (
            run_id TEXT PRIMARY KEY,
            workflow_id TEXT,
            workflow_name TEXT NOT NULL,
            status TEXT NOT NULL,
            created_at DOUBLE NOT NULL,
            finished_at DOUBLE,
            spec_hash TEXT NOT NULL,
            record_json TEXT NOT NULL
        )
    """)
