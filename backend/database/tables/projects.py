"""Projects and related tables."""


def create_projects_table(conn):
    """Create projects table."""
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


def create_project_sessions_table(conn):
    """Create project_sessions table for tracking open projects."""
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


def create_wells_table(conn):
    """Create wells table."""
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


def create_datasets_table(conn):
    """Create datasets table."""
    conn.execute("""
        CREATE TABLE IF NOT EXISTS datasets (
            dataset_id TEXT PRIMARY KEY,
            well_id TEXT NOT NULL REFERENCES wells(well_id),
            dataset_name TEXT NOT NULL,
            dataset_type TEXT NOT NULL,
            service_company TEXT,
            run_number INTEGER,
            logging_date DATE,
            depth_from DOUBLE,
            depth_to DOUBLE,
            depth_type TEXT NOT NULL,
            source_file_id TEXT,
            date_loaded TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            loaded_by TEXT NOT NULL REFERENCES users(user_id),
            notes TEXT,
            is_active BOOLEAN NOT NULL DEFAULT TRUE
        )
    """)
