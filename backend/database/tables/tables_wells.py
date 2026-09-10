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
    conn.execute("ALTER TABLE wells ADD COLUMN IF NOT EXISTS uwi TEXT")
    conn.execute("ALTER TABLE wells ADD COLUMN IF NOT EXISTS operator TEXT")
    conn.execute("ALTER TABLE wells ADD COLUMN IF NOT EXISTS country TEXT")
    conn.execute("ALTER TABLE wells ADD COLUMN IF NOT EXISTS basin TEXT")
    conn.execute("ALTER TABLE wells ADD COLUMN IF NOT EXISTS field TEXT")
    conn.execute("ALTER TABLE wells ADD COLUMN IF NOT EXISTS platform TEXT")
    conn.execute("ALTER TABLE wells ADD COLUMN IF NOT EXISTS license_block TEXT")
    conn.execute("ALTER TABLE wells ADD COLUMN IF NOT EXISTS surface_x DOUBLE")
    conn.execute("ALTER TABLE wells ADD COLUMN IF NOT EXISTS surface_y DOUBLE")
    conn.execute("ALTER TABLE wells ADD COLUMN IF NOT EXISTS surface_latitude DOUBLE")
    conn.execute("ALTER TABLE wells ADD COLUMN IF NOT EXISTS surface_longitude DOUBLE")
    conn.execute("ALTER TABLE wells ADD COLUMN IF NOT EXISTS kb_elevation DOUBLE")
    conn.execute("ALTER TABLE wells ADD COLUMN IF NOT EXISTS gl_elevation DOUBLE")
    conn.execute("ALTER TABLE wells ADD COLUMN IF NOT EXISTS water_depth DOUBLE")
    conn.execute("ALTER TABLE wells ADD COLUMN IF NOT EXISTS total_depth DOUBLE")
    conn.execute("ALTER TABLE wells ADD COLUMN IF NOT EXISTS total_depth_tvd DOUBLE")
    conn.execute("ALTER TABLE wells ADD COLUMN IF NOT EXISTS well_type TEXT")
    conn.execute("ALTER TABLE wells ADD COLUMN IF NOT EXISTS status TEXT")
    conn.execute("ALTER TABLE wells ADD COLUMN IF NOT EXISTS spud_date DATE")
    conn.execute("ALTER TABLE wells ADD COLUMN IF NOT EXISTS completion_date DATE")
    conn.execute("ALTER TABLE wells ADD COLUMN IF NOT EXISTS rig_name TEXT")
    conn.execute("ALTER TABLE wells ADD COLUMN IF NOT EXISTS date_loaded TIMESTAMP")
    conn.execute("ALTER TABLE wells ADD COLUMN IF NOT EXISTS notes TEXT")
    conn.execute("ALTER TABLE wells ADD COLUMN IF NOT EXISTS is_active BOOLEAN")
    conn.execute("UPDATE wells SET date_loaded = COALESCE(date_loaded, CURRENT_TIMESTAMP)")
    conn.execute("UPDATE wells SET is_active = COALESCE(is_active, TRUE)")
