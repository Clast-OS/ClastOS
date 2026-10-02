"""Workflow and canvas tables."""
from .regressor_models import create_regressor_models_table
from .regressor_models import create_regressor_models_table
from .workflow_instances import create_workflow_instances_table
from .workflow_executions import create_workflow_executions_table
from .workflow_runs import create_workflow_runs_table


def create_workflows_table(conn):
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
