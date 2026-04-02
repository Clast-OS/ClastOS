def create_workflow_runs_table(conn):
    conn.execute("""
        CREATE TABLE IF NOT EXISTS workflow_runs (
            run_id TEXT PRIMARY KEY,
            workflow_id TEXT NOT NULL REFERENCES workflows(workflow_id),
            well_id TEXT NOT NULL REFERENCES wells(well_id),
            run_by TEXT NOT NULL REFERENCES users(user_id),
            run_date TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            status TEXT NOT NULL,
            parameters_used TEXT NOT NULL,
            output_curve_ids TEXT,
            duration_seconds DOUBLE,
            error_message TEXT
        )
    """)
