"""Display defaults and curves tables."""


def create_curve_display_defaults_table(conn):
    conn.execute("""
        CREATE TABLE IF NOT EXISTS curve_display_defaults (
            quantity_type TEXT PRIMARY KEY,
            display_name TEXT NOT NULL,
            color_hex TEXT NOT NULL,
            scale_min REAL NOT NULL,
            scale_max REAL NOT NULL,
            scale_type TEXT NOT NULL DEFAULT 'linear',
            scale_reversed BOOLEAN NOT NULL DEFAULT FALSE,
            track_width INTEGER NOT NULL DEFAULT 3,
            overlay_group TEXT,
            unit_preferred TEXT,
            palette_json TEXT,
            description TEXT
        )
    """)


def create_curves_table(conn):
    conn.execute("""
        CREATE TABLE IF NOT EXISTS curves (
            curve_id TEXT PRIMARY KEY,
            dataset_id TEXT NOT NULL REFERENCES datasets(dataset_id),
            well_id TEXT NOT NULL REFERENCES wells(well_id),
            curve_name TEXT NOT NULL,
            curve_name_original TEXT,
            curve_type TEXT NOT NULL,
            unit_original TEXT,
            unit TEXT NOT NULL,
            unit_conversion_applied BOOLEAN NOT NULL DEFAULT FALSE,
            unit_conversion_note TEXT,
            depth_from DOUBLE NOT NULL,
            depth_to DOUBLE NOT NULL,
            sample_rate DOUBLE,
            null_value DOUBLE,
            point_count INTEGER NOT NULL,
            min_value DOUBLE,
            max_value DOUBLE,
            mean_value DOUBLE,
            version_number INTEGER NOT NULL DEFAULT 1,
            parent_curve_id TEXT REFERENCES curves(curve_id),
            processing_note TEXT,
            curve_group TEXT,
            date_loaded TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            loaded_by TEXT NOT NULL REFERENCES users(user_id),
            is_active BOOLEAN NOT NULL DEFAULT TRUE
        )
    """)
    conn.execute("ALTER TABLE curves ADD COLUMN IF NOT EXISTS curve_name_original TEXT")
    conn.execute("ALTER TABLE curves ADD COLUMN IF NOT EXISTS unit_original TEXT")
    conn.execute("ALTER TABLE curves ADD COLUMN IF NOT EXISTS unit_conversion_applied BOOLEAN")
    conn.execute("ALTER TABLE curves ADD COLUMN IF NOT EXISTS unit_conversion_note TEXT")
    conn.execute("ALTER TABLE curves ADD COLUMN IF NOT EXISTS sample_rate DOUBLE")
    conn.execute("ALTER TABLE curves ADD COLUMN IF NOT EXISTS null_value DOUBLE")
    conn.execute("ALTER TABLE curves ADD COLUMN IF NOT EXISTS min_value DOUBLE")
    conn.execute("ALTER TABLE curves ADD COLUMN IF NOT EXISTS max_value DOUBLE")
    conn.execute("ALTER TABLE curves ADD COLUMN IF NOT EXISTS mean_value DOUBLE")
    conn.execute("ALTER TABLE curves ADD COLUMN IF NOT EXISTS version_number INTEGER")
    conn.execute("ALTER TABLE curves ADD COLUMN IF NOT EXISTS parent_curve_id TEXT")
    conn.execute("ALTER TABLE curves ADD COLUMN IF NOT EXISTS processing_note TEXT")
    # Named sub-folder inside a dataset (e.g. SONIC_LAB). NULL = ungrouped,
    # the curve sits directly under its dataset in the browser.
    conn.execute("ALTER TABLE curves ADD COLUMN IF NOT EXISTS curve_group TEXT")
    conn.execute("ALTER TABLE curves ADD COLUMN IF NOT EXISTS date_loaded TIMESTAMP")
    conn.execute("ALTER TABLE curves ADD COLUMN IF NOT EXISTS is_active BOOLEAN")
    conn.execute("UPDATE curves SET unit_conversion_applied = COALESCE(unit_conversion_applied, FALSE)")
    conn.execute("UPDATE curves SET point_count = COALESCE(point_count, 0)")
    conn.execute("UPDATE curves SET version_number = COALESCE(version_number, 1)")
    conn.execute("UPDATE curves SET date_loaded = COALESCE(date_loaded, CURRENT_TIMESTAMP)")
    conn.execute("UPDATE curves SET is_active = COALESCE(is_active, TRUE)")
