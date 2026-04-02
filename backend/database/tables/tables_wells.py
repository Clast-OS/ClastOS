"""Wells table."""


def create_wells_table(conn):
    conn.execute("""
        CREATE TABLE IF NOT EXISTS wells (
            well_id TEXT PRIMARY KEY,
            project_id TEXT NOT NULL REFERENCES projects(project_id),
            well_name TEXT NOT NULL,
            uwi TEXT,
            operator TEXT,
            country TEXT,
            basin TEXT,
            field TEXT,
            platform TEXT,
            license_block TEXT,
            surface_x DOUBLE,
            surface_y DOUBLE,
            surface_latitude DOUBLE,
            surface_longitude DOUBLE,
            kb_elevation DOUBLE,
            gl_elevation DOUBLE,
            water_depth DOUBLE,
            total_depth DOUBLE,
            total_depth_tvd DOUBLE,
            well_type TEXT,
            status TEXT,
            spud_date DATE,
            completion_date DATE,
            rig_name TEXT,
            date_loaded TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            loaded_by TEXT NOT NULL REFERENCES users(user_id),
            notes TEXT,
            is_active BOOLEAN NOT NULL DEFAULT TRUE
        )
    """)
