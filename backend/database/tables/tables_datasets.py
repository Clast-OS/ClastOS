"""Datasets table."""


def create_datasets_table(conn):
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
            is_active BOOLEAN NOT NULL DEFAULT TRUE,
            waveform_channels TEXT
        )
    """)
    conn.execute("ALTER TABLE datasets ADD COLUMN IF NOT EXISTS service_company TEXT")
    conn.execute("ALTER TABLE datasets ADD COLUMN IF NOT EXISTS run_number INTEGER")
    conn.execute("ALTER TABLE datasets ADD COLUMN IF NOT EXISTS logging_date DATE")
    conn.execute("ALTER TABLE datasets ADD COLUMN IF NOT EXISTS depth_from DOUBLE")
    conn.execute("ALTER TABLE datasets ADD COLUMN IF NOT EXISTS depth_to DOUBLE")
    conn.execute("ALTER TABLE datasets ADD COLUMN IF NOT EXISTS source_file_id TEXT")
    conn.execute("ALTER TABLE datasets ADD COLUMN IF NOT EXISTS date_loaded TIMESTAMP")
    conn.execute("ALTER TABLE datasets ADD COLUMN IF NOT EXISTS notes TEXT")
    conn.execute("ALTER TABLE datasets ADD COLUMN IF NOT EXISTS is_active BOOLEAN")
    conn.execute("ALTER TABLE datasets ADD COLUMN IF NOT EXISTS waveform_channels TEXT")
    conn.execute("UPDATE datasets SET date_loaded = COALESCE(date_loaded, CURRENT_TIMESTAMP)")
    conn.execute("UPDATE datasets SET is_active = COALESCE(is_active, TRUE)")
