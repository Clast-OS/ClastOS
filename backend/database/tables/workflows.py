"""Workflow and canvas tables."""


def create_workflows_table(conn):
    """Create workflows table."""
    conn.execute("""
        CREATE TABLE IF NOT EXISTS workflows (
            workflow_id TEXT PRIMARY KEY,
            project_id TEXT NOT NULL REFERENCES projects(project_id),
            workflow_name TEXT NOT NULL,
            description TEXT,
            created_by TEXT NOT NULL REFERENCES users(user_id),
            created_date TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            last_modified TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            is_template BOOLEAN NOT NULL DEFAULT FALSE,
            definition TEXT NOT NULL,
            version_number INTEGER NOT NULL DEFAULT 1
        )
    """)


def create_canvas_documents_table(conn):
    """Create canvas_documents table."""
    conn.execute("""
        CREATE TABLE IF NOT EXISTS canvas_documents (
            canvas_id TEXT PRIMARY KEY,
            project_id TEXT NOT NULL REFERENCES projects(project_id),
            name TEXT NOT NULL,
            canvas_json TEXT NOT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            is_active BOOLEAN NOT NULL DEFAULT TRUE
        )
    """)


def create_workflow_instances_table(conn):
    """Create workflow_instances table."""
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


def create_workflow_executions_table(conn):
    """Create workflow_executions table."""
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


def create_workflow_runs_table(conn):
    """Create workflow_runs table."""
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
