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
