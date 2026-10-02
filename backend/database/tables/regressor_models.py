def create_regressor_models_table(conn):
    conn.execute("""
        CREATE TABLE IF NOT EXISTS workflow_regressor_models (
            model_id TEXT PRIMARY KEY,
            project_id TEXT NOT NULL REFERENCES projects(project_id),
            name TEXT NOT NULL,
            algorithm TEXT NOT NULL,
            target TEXT NOT NULL,
            model_json TEXT NOT NULL,
            summary_json TEXT,
            created_by TEXT NOT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
    """)
