"""Vault and audit tables."""


def create_vault_files_table(conn):
    """Create vault_files table for storing uploaded files."""
    conn.execute("""
        CREATE TABLE IF NOT EXISTS vault_files (
            file_id TEXT PRIMARY KEY,
            project_id TEXT REFERENCES projects(project_id),
            well_id TEXT REFERENCES wells(well_id),
            file_name TEXT NOT NULL,
            file_path TEXT NOT NULL,
            file_type TEXT NOT NULL,
            file_size_bytes INTEGER NOT NULL,
            checksum_sha256 TEXT NOT NULL,
            date_loaded TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            loaded_by TEXT NOT NULL REFERENCES users(user_id),
            source_system TEXT,
            is_verified BOOLEAN NOT NULL DEFAULT FALSE,
            last_verified TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            notes TEXT
        )
    """)
    conn.execute("ALTER TABLE vault_files ADD COLUMN IF NOT EXISTS project_id TEXT")


def create_audit_log_table(conn):
    """Create audit_log table (append-only)."""
    conn.execute("""
        CREATE TABLE IF NOT EXISTS audit_log (
            log_id TEXT PRIMARY KEY,
            timestamp TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            user_id TEXT NOT NULL REFERENCES users(user_id),
            username TEXT NOT NULL,
            action_type TEXT NOT NULL,
            object_type TEXT NOT NULL,
            object_id TEXT NOT NULL,
            object_name TEXT NOT NULL,
            description TEXT NOT NULL,
            parameters TEXT,
            before_value TEXT,
            after_value TEXT,
            workflow_id TEXT,
            agent_action BOOLEAN NOT NULL DEFAULT FALSE,
            agent_confidence DOUBLE
        )
    """)
