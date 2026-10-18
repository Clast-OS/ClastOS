"""Capillary pressure tables."""


def create_cp_datasets_table(conn):
    conn.execute("""
        CREATE TABLE IF NOT EXISTS cp_datasets (
            dataset_id TEXT PRIMARY KEY,
            project_id TEXT NOT NULL,
            well_id TEXT,
            name TEXT NOT NULL,
            measurement_type TEXT NOT NULL,
            source_file TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            metadata_json TEXT,
            derived_dataset_id TEXT,
            porosity_curve_id TEXT,
            permeability_curve_id TEXT
        )
    """)
    for col in ("derived_dataset_id", "porosity_curve_id", "permeability_curve_id"):
        try:
            conn.execute(f"ALTER TABLE cp_datasets ADD COLUMN IF NOT EXISTS {col} TEXT")
        except Exception:
            pass


def create_cp_samples_table(conn):
    conn.execute("""
        CREATE TABLE IF NOT EXISTS cp_samples (
            sample_id TEXT PRIMARY KEY,
            dataset_id TEXT NOT NULL REFERENCES cp_datasets(dataset_id),
            sample_name TEXT NOT NULL,
            depth_m DOUBLE,
            porosity DOUBLE,
            permeability_md DOUBLE,
            pore_volume_cm3 DOUBLE,
            bulk_volume_cm3 DOUBLE,
            metadata_json TEXT
        )
    """)


def create_cp_points_table(conn):
    conn.execute("""
        CREATE TABLE IF NOT EXISTS cp_points (
            point_id TEXT PRIMARY KEY,
            sample_id TEXT NOT NULL REFERENCES cp_samples(sample_id),
            point_index INTEGER NOT NULL,
            pc_psia DOUBLE,
            sw_frac DOUBLE,
            raw_json TEXT
        )
    """)