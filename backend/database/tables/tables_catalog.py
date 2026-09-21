"""Layer 0 — semantic backbone catalog tables.

These tables together form the PWLS-anchored measurement vocabulary shared
by the LAS loader, the ImportWizard, the scope resolver, and the agent
tools. They are reference data — seeded at schema init from the bundled
PWLS JSON files in backend/database/data/ — and grow over time through
user corrections and smart alias learning.

Ownership map:
- pwls_properties      — full PWLS property tree (3,662 rows, browsable)
- pwls_companies       — PWLS companyCode → vendor name
- pwls_tools           — PWLS tool catalog (toolCode → marketing / method)
- pwls_curve_tool_map  — mnemonic × company → tool bridge
- pwls_curve_aliases   — mnemonic dictionary (42k rows) from curves.json
- measurement_pwls_map — hand-curated internal_code ↔ PWLS property
- quantity_units       — legal units + conversion factors by quantity class
- lab_column_aliases   — RCA/SCAL column aliases (learned from user edits)
- fields               — first-class field entity for field-level thresholds
- curve_health_defaults / field_curve_health_overrides
"""
from __future__ import annotations


def create_catalog_tables(conn) -> None:
    """Create every Layer 0 catalog table. Idempotent."""

    conn.execute("""
        CREATE TABLE IF NOT EXISTS pwls_companies (
            company_code INTEGER PRIMARY KEY,
            company_name TEXT NOT NULL
        )
    """)
    conn.execute("""
        CREATE TABLE IF NOT EXISTS pwls_tools (
            tool_code TEXT PRIMARY KEY,
            company_code INTEGER,
            tool_group TEXT,
            marketing_name TEXT,
            description TEXT,
            generic_type TEXT,
            logging_method TEXT
        )
    """)
    conn.execute("""
        CREATE TABLE IF NOT EXISTS pwls_curve_tool_map (
            mnemonic TEXT NOT NULL,
            mnemonic_norm TEXT NOT NULL,
            company_code INTEGER,
            tool_code TEXT NOT NULL
        )
    """)
    conn.execute("""
        CREATE TABLE IF NOT EXISTS pwls_curve_aliases (
            mnemonic TEXT NOT NULL,
            mnemonic_norm TEXT NOT NULL,
            company_code INTEGER,
            property_name TEXT NOT NULL,
            quantity_name TEXT,
            description TEXT
        )
    """)
    conn.execute("""
        CREATE TABLE IF NOT EXISTS measurement_pwls_map (
            internal_code TEXT PRIMARY KEY,
            pwls_name TEXT,
            pwls_guid TEXT,
            canonical_unit TEXT,
            source TEXT NOT NULL DEFAULT 'seed',
            description TEXT
        )
    """)
    conn.execute("""
        CREATE TABLE IF NOT EXISTS quantity_units (
            quantity_name TEXT PRIMARY KEY,
            canonical_unit TEXT NOT NULL,
            legal_units_json TEXT NOT NULL,
            conversions_json TEXT NOT NULL
        )
    """)
    conn.execute("""
        CREATE TABLE IF NOT EXISTS lab_column_aliases (
            id TEXT PRIMARY KEY,
            raw_name TEXT NOT NULL,
            raw_name_norm TEXT NOT NULL,
            measurement TEXT NOT NULL,
            pwls_guid TEXT,
            canonical_unit TEXT,
            lab_vendor TEXT,
            dataset_type TEXT,
            source TEXT NOT NULL DEFAULT 'seed',
            confidence DOUBLE NOT NULL DEFAULT 1.0,
            uses_count INTEGER NOT NULL DEFAULT 1,
            last_used TIMESTAMP,
            added_by TEXT,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
    """)
    conn.execute("""
        CREATE TABLE IF NOT EXISTS fields (
            field_id TEXT PRIMARY KEY,
            project_id TEXT,
            field_name TEXT NOT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
    """)
    conn.execute("""
        CREATE TABLE IF NOT EXISTS curve_health_defaults (
            measurement TEXT PRIMARY KEY,
            min_coverage_pct DOUBLE,
            min_non_null_count INTEGER,
            min_value DOUBLE,
            max_value DOUBLE
        )
    """)
    conn.execute("""
        CREATE TABLE IF NOT EXISTS field_curve_health_overrides (
            field_id TEXT NOT NULL,
            measurement TEXT NOT NULL,
            min_coverage_pct DOUBLE,
            min_non_null_count INTEGER,
            min_value DOUBLE,
            max_value DOUBLE,
            PRIMARY KEY (field_id, measurement)
        )
    """)

    try:
        conn.execute("ALTER TABLE pwls_curve_tool_map ADD COLUMN mnemonic_norm TEXT")
    except Exception:
        pass
    try:
        conn.execute("ALTER TABLE pwls_curve_tool_map ADD COLUMN company_code INTEGER")
    except Exception:
        pass
    try:
        conn.execute("ALTER TABLE pwls_curve_tool_map ADD COLUMN tool_code TEXT")
    except Exception:
        pass
    try:
        conn.execute("ALTER TABLE pwls_curve_aliases ADD COLUMN mnemonic_norm TEXT")
    except Exception:
        pass
    try:
        conn.execute("ALTER TABLE pwls_curve_aliases ADD COLUMN company_code INTEGER")
    except Exception:
        pass
    try:
        conn.execute("ALTER TABLE pwls_curve_aliases ADD COLUMN property_name TEXT")
    except Exception:
        pass
    try:
        conn.execute("ALTER TABLE pwls_curve_aliases ADD COLUMN quantity_name TEXT")
    except Exception:
        pass
    try:
        conn.execute("ALTER TABLE pwls_curve_aliases ADD COLUMN description TEXT")
    except Exception:
        pass

    # `pwls_properties` already exists from the legacy loader path. Add the
    # richer columns the new browse/tree APIs need without breaking older
    # code that still reads property_id/property_name/quantity_type/base_unit.
    try:
        conn.execute("ALTER TABLE pwls_properties ADD COLUMN parent_name TEXT")
    except Exception:
        pass
    try:
        conn.execute("ALTER TABLE pwls_properties ADD COLUMN sort_order INTEGER")
    except Exception:
        pass
    try:
        conn.execute("ALTER TABLE pwls_properties ADD COLUMN is_abstract BOOLEAN")
    except Exception:
        pass

    # `curves` needs a first-class measurement identity so scope, crossplot,
    # the loader, and the agent all read the same column instead of redoing
    # an alias join at query time.
    try:
        conn.execute("ALTER TABLE curves ADD COLUMN measurement TEXT")
    except Exception:
        pass
    try:
        conn.execute("ALTER TABLE curves ADD COLUMN measurement_source TEXT")
    except Exception:
        pass
    try:
        conn.execute("ALTER TABLE curves ADD COLUMN tool_code TEXT")
    except Exception:
        pass

    # `curves` carries precomputed inventory rollups so coverage views are
    # one GROUP BY with no curve_data scan: family stamped from PWLS at
    # commit time, valid/total counts stamped alongside. Backfilled in
    # background for pre-existing rows (services.coverage_backfill).
    try:
        conn.execute("ALTER TABLE curves ADD COLUMN family TEXT")
    except Exception:
        pass
    try:
        conn.execute("ALTER TABLE curves ADD COLUMN valid_count INTEGER")
    except Exception:
        pass
    try:
        conn.execute("ALTER TABLE curves ADD COLUMN total_count INTEGER")
    except Exception:
        pass

    try:
        conn.execute("""
            UPDATE pwls_curve_tool_map
            SET mnemonic_norm = regexp_replace(lower(COALESCE(mnemonic, '')), '[^a-z0-9]+', '', 'g')
            WHERE mnemonic_norm IS NULL OR mnemonic_norm = ''
        """)
    except Exception:
        pass
    try:
        conn.execute("""
            UPDATE pwls_curve_aliases
            SET mnemonic_norm = regexp_replace(lower(COALESCE(mnemonic, '')), '[^a-z0-9]+', '', 'g')
            WHERE mnemonic_norm IS NULL OR mnemonic_norm = ''
        """)
    except Exception:
        pass

    conn.execute("""
        CREATE INDEX IF NOT EXISTS idx_pwls_curve_aliases_lookup
        ON pwls_curve_aliases (mnemonic_norm, company_code)
    """)
    conn.execute("""
        CREATE INDEX IF NOT EXISTS idx_pwls_curve_tool_lookup
        ON pwls_curve_tool_map (mnemonic_norm, company_code)
    """)
    conn.execute("""
        CREATE INDEX IF NOT EXISTS idx_lab_column_aliases_lookup
        ON lab_column_aliases (raw_name_norm, dataset_type, lab_vendor)
    """)
    conn.execute("""
        CREATE INDEX IF NOT EXISTS idx_curves_measurement
        ON curves (measurement)
    """)
