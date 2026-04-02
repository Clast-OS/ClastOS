def create_workflow_executions_table(conn):
    conn.execute("""
        CREATE TABLE IF NOT EXISTS workflow_executions (
            execution_id TEXT PRIMARY KEY,
            workflow_id TEXT NOT NULL REFERENCES workflow_instances(workflow_id),
            started_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            completed_at TIMESTAMP,
            run_by TEXT NOT NULL,
            scope_json TEXT NOT NULL,
            result_json TEXT NOT NULL,
            status TEXT NOT NULL,
            triggered_by TEXT NOT NULL
        )
    """)
