def create_workflow_instances_table(conn):
    conn.execute("""
        CREATE TABLE IF NOT EXISTS workflow_instances (
            workflow_id TEXT PRIMARY KEY,
            project_id TEXT NOT NULL REFERENCES projects(project_id),
            name TEXT NOT NULL,
            workflow_json TEXT NOT NULL,
            scope TEXT NOT NULL,
            template_only BOOLEAN NOT NULL DEFAULT FALSE,
            last_run_at TIMESTAMP,
            last_run_by TEXT,
            created_by TEXT NOT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            status TEXT NOT NULL
        )
    """)
