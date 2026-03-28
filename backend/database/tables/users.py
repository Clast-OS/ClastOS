"""Users table definition."""


def create_users_table(conn):
    """Create users table for user management."""
    conn.execute("""
        CREATE TABLE IF NOT EXISTS users (
            user_id TEXT PRIMARY KEY,
            username TEXT NOT NULL,
            machine_name TEXT NOT NULL,
            role TEXT NOT NULL,
            created_date TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            last_active TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            is_active BOOLEAN NOT NULL DEFAULT TRUE
        )
    """)


def seed_system_user(conn):
    """Insert system user for automated actions."""
    conn.execute("""
        INSERT OR IGNORE INTO users (user_id, username, machine_name, role, is_active)
        VALUES ('SYSTEM', 'SYSTEM', 'SYSTEM', 'admin', TRUE)
    """)
