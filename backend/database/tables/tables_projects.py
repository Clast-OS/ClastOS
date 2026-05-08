"""Projects table."""


def create_projects_table(conn):
    conn.execute("""
        CREATE TABLE IF NOT EXISTS projects (
            project_id TEXT PRIMARY KEY,
            project_name TEXT NOT NULL,
            created_date TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            last_modified TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            coordinate_system TEXT NOT NULL,
            depth_reference TEXT NOT NULL,
            unit_system TEXT NOT NULL CHECK (unit_system IN ('ft', 'm')),
            created_by TEXT NOT NULL REFERENCES users(user_id),
            software_version TEXT NOT NULL,
            notes TEXT
        )
    """)
    conn.execute("ALTER TABLE projects ADD COLUMN IF NOT EXISTS created_date TIMESTAMP")
    conn.execute("ALTER TABLE projects ADD COLUMN IF NOT EXISTS last_modified TIMESTAMP")
    conn.execute("ALTER TABLE projects ADD COLUMN IF NOT EXISTS notes TEXT")
    conn.execute("UPDATE projects SET created_date = COALESCE(created_date, CURRENT_TIMESTAMP)")
    conn.execute("UPDATE projects SET last_modified = COALESCE(last_modified, created_date, CURRENT_TIMESTAMP)")
