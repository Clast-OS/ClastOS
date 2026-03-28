"""Curves, aliases, and display defaults tables."""


def create_aliases_table(conn):
    """Create aliases table for curve name standardization."""
    conn.execute("""
        CREATE TABLE IF NOT EXISTS aliases (
            alias_id TEXT PRIMARY KEY,
            original_name TEXT NOT NULL,
            mnemonic TEXT,
            standard_mnemonic TEXT NOT NULL,
            pwls_property_id TEXT,
            pwls_tool_class TEXT,
            quantity_type TEXT,
            confidence TEXT NOT NULL,
            source TEXT NOT NULL,
            pwls_version TEXT,
            added_by TEXT REFERENCES users(user_id),
            added_date TIMESTAMP,
            notes TEXT
        )
    """)
    conn.execute("ALTER TABLE aliases ADD COLUMN IF NOT EXISTS mnemonic TEXT")
    conn.execute("ALTER TABLE aliases ADD COLUMN IF NOT EXISTS quantity_type TEXT")
    conn.execute("UPDATE aliases SET mnemonic = COALESCE(mnemonic, original_name)")


def create_pwls_properties_table(conn):
    """Create pwls_properties table."""
    conn.execute("""
        CREATE TABLE IF NOT EXISTS pwls_properties (
            property_id TEXT PRIMARY KEY,
            property_name TEXT NOT NULL,
            quantity_type TEXT,
            base_unit TEXT,
            description TEXT,
            last_synced TIMESTAMP
        )
    """)


def create_curve_display_defaults_table(conn):
    """Create curve_display_defaults table."""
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


def create_null_value_registry_table(conn):
    """Create null_value_registry table."""
    conn.execute("""
        CREATE TABLE IF NOT EXISTS null_value_registry (
            registry_id TEXT PRIMARY KEY,
            value DOUBLE NOT NULL,
            label TEXT NOT NULL,
            source TEXT NOT NULL,
            confidence TEXT NOT NULL,
            curve_type TEXT,
            project_id TEXT REFERENCES projects(project_id),
            added_by TEXT REFERENCES users(user_id),
            notes TEXT
        )
    """)


def create_curve_type_ranges_table(conn):
    """Create curve_type_ranges table."""
    conn.execute("""
        CREATE TABLE IF NOT EXISTS curve_type_ranges (
            curve_type TEXT PRIMARY KEY,
            min_physical DOUBLE NOT NULL,
            max_physical DOUBLE NOT NULL,
            min_typical DOUBLE NOT NULL,
            max_typical DOUBLE NOT NULL,
            unit TEXT NOT NULL,
            notes TEXT
        )
    """)


def create_curves_table(conn):
    """Create curves table."""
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
