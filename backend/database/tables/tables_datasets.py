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
            is_active BOOLEAN NOT NULL DEFAULT TRUE
        )
    """)
