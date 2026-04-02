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
            date_loaded TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            loaded_by TEXT NOT NULL REFERENCES users(user_id),
            is_active BOOLEAN NOT NULL DEFAULT TRUE
        )
    """)
