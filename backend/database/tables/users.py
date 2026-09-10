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
    conn.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS machine_name TEXT")
    conn.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS created_date TIMESTAMP")
    conn.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS last_active TIMESTAMP")
    conn.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active BOOLEAN")
    conn.execute("UPDATE users SET machine_name = COALESCE(machine_name, 'UNKNOWN')")
    conn.execute("UPDATE users SET created_date = COALESCE(created_date, CURRENT_TIMESTAMP)")
    conn.execute("UPDATE users SET last_active = COALESCE(last_active, CURRENT_TIMESTAMP)")
    conn.execute("UPDATE users SET is_active = COALESCE(is_active, TRUE)")


def seed_system_user(conn):
    """Insert system user for automated actions."""
    conn.execute("""
        INSERT OR IGNORE INTO users (user_id, username, machine_name, role, is_active)
        VALUES ('SYSTEM', 'SYSTEM', 'SYSTEM', 'admin', TRUE)
    """)
