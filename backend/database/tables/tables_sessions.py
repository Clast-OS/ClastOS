"""Project sessions table."""


def create_project_sessions_table(conn):
    conn.execute("""
        CREATE TABLE IF NOT EXISTS project_sessions (
            session_id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL REFERENCES users(user_id),
            opened_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            last_heartbeat TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            closed_at TIMESTAMP,
            mode TEXT NOT NULL,
            machine_name TEXT NOT NULL
        )
    """)
