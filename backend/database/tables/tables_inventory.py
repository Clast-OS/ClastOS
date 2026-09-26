"""Durable, project-scoped inventory catalog tables.

External archive files are described here without copying source payloads into
ClastOS. IDs are application-generated UUID strings and catalog rows are
soft-deletable so an archive can be rescanned or retired safely.
"""
from __future__ import annotations


def create_inventory_tables(conn) -> None:
    conn.execute("""
        CREATE TABLE IF NOT EXISTS inventory_sources (
            source_id TEXT PRIMARY KEY,
            project_id TEXT,
            root_path TEXT NOT NULL,
            display_name TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'queued',
            scanner_version TEXT NOT NULL,
            source_fingerprint TEXT,
            scan_started_at TIMESTAMP,
            scan_completed_at TIMESTAMP,
            is_active BOOLEAN NOT NULL DEFAULT TRUE,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
    """)
    conn.execute("""
        CREATE TABLE IF NOT EXISTS inventory_assets (
            asset_id TEXT PRIMARY KEY,
            source_id TEXT NOT NULL,
            relative_path TEXT NOT NULL,
            extension TEXT,
            size_bytes BIGINT,
            modified_at DOUBLE,
            fingerprint TEXT,
            asset_kind TEXT,
            domain_tags_json TEXT NOT NULL DEFAULT '[]',
            probe_status TEXT NOT NULL DEFAULT 'not_probed',
            probe_json TEXT,
            is_active BOOLEAN NOT NULL DEFAULT TRUE,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE (source_id, relative_path)
        )
    """)
    conn.execute("""
        CREATE TABLE IF NOT EXISTS inventory_semantics (
            semantic_id TEXT PRIMARY KEY,
            asset_id TEXT NOT NULL,
            source_name TEXT NOT NULL,
            measurement_code TEXT,
            pwls_name TEXT,
            pwls_guid TEXT,
            canonical_unit TEXT,
            osdu_business_value_srn TEXT,
            osdu_family_srn TEXT,
            osdu_main_family_srn TEXT,
            osdu_type_srn TEXT,
            mapping_status TEXT NOT NULL,
            mapping_method TEXT,
            evidence_json TEXT,
            is_active BOOLEAN NOT NULL DEFAULT TRUE,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            depth_from DOUBLE,
            depth_to DOUBLE,
            depth_unit TEXT,
            valid_pct DOUBLE
        )
    """)
    conn.execute("""
        CREATE TABLE IF NOT EXISTS inventory_tables (
            table_id TEXT PRIMARY KEY,
            asset_id TEXT NOT NULL,
            table_name TEXT NOT NULL,
            row_estimate BIGINT,
            columns_json TEXT NOT NULL DEFAULT '[]',
            classification TEXT,
            key_columns_json TEXT NOT NULL DEFAULT '[]',
            is_active BOOLEAN NOT NULL DEFAULT TRUE,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
    """)
    conn.execute("""
        CREATE TABLE IF NOT EXISTS inventory_documents (
            document_id TEXT PRIMARY KEY,
            asset_id TEXT NOT NULL,
            page_count BIGINT,
            text_chars BIGINT,
            text_status TEXT,
            ocr_backend TEXT,
            summary_json TEXT,
            is_active BOOLEAN NOT NULL DEFAULT TRUE,
            well_name TEXT,
            document_kind TEXT,
            evidence_status TEXT,
            candidates_json TEXT,
            staging_status TEXT NOT NULL DEFAULT 'unreviewed',
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
    """)
    conn.execute("""
        CREATE TABLE IF NOT EXISTS inventory_document_candidates (
            candidate_id TEXT PRIMARY KEY,
            document_id TEXT NOT NULL,
            asset_id TEXT NOT NULL,
            well_name TEXT,
            page_index INTEGER,
            candidate_type TEXT NOT NULL,
            evidence_text TEXT,
            data_json TEXT,
            evidence_status TEXT NOT NULL DEFAULT 'candidate',
            is_active BOOLEAN NOT NULL DEFAULT TRUE,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
    """)
    conn.execute("""
        CREATE TABLE IF NOT EXISTS inventory_briefings (
            briefing_id TEXT PRIMARY KEY,
            project_id TEXT,
            source_id TEXT,
            status TEXT NOT NULL DEFAULT 'complete',
            briefing_json TEXT NOT NULL,
            is_active BOOLEAN NOT NULL DEFAULT TRUE,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
    """)
    conn.execute("""
        CREATE TABLE IF NOT EXISTS inventory_duplicates (
            duplicate_group_id TEXT NOT NULL,
            asset_id TEXT NOT NULL,
            fingerprint TEXT NOT NULL,
            canonical_asset_id TEXT,
            status TEXT NOT NULL DEFAULT 'candidate',
            is_active BOOLEAN NOT NULL DEFAULT TRUE,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (duplicate_group_id, asset_id)
        )
    """)
    conn.execute("""
        CREATE TABLE IF NOT EXISTS inventory_manifests (
            manifest_id TEXT PRIMARY KEY,
            project_id TEXT,
            source_id TEXT,
            status TEXT NOT NULL DEFAULT 'proposed',
            manifest_json TEXT NOT NULL,
            is_active BOOLEAN NOT NULL DEFAULT TRUE,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
    """)
    conn.execute("""
        CREATE TABLE IF NOT EXISTS semantic_sources (
            source_id TEXT PRIMARY KEY,
            source_type TEXT NOT NULL,
            name TEXT NOT NULL,
            version TEXT NOT NULL,
            uri TEXT NOT NULL,
            checksum TEXT NOT NULL,
            license_text TEXT,
            status TEXT NOT NULL DEFAULT 'pinned',
            is_active BOOLEAN NOT NULL DEFAULT TRUE,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
    """)
    conn.execute("""
        CREATE TABLE IF NOT EXISTS semantic_crosswalk (
            crosswalk_id TEXT PRIMARY KEY,
            source_id TEXT NOT NULL,
            measurement_code TEXT NOT NULL,
            pwls_name TEXT,
            pwls_guid TEXT,
            canonical_unit TEXT,
            osdu_business_value_srn TEXT,
            osdu_family_srn TEXT,
            osdu_main_family_srn TEXT,
            osdu_type_srn TEXT,
            mapping_status TEXT NOT NULL,
            mapping_method TEXT NOT NULL,
            evidence_json TEXT,
            is_active BOOLEAN NOT NULL DEFAULT TRUE,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE (source_id, measurement_code)
        )
    """)
    conn.execute("""
        CREATE TABLE IF NOT EXISTS osdu_reference_values (
            value_id TEXT PRIMARY KEY,
            source_id TEXT NOT NULL,
            kind TEXT NOT NULL,
            code TEXT,
            name TEXT,
            description TEXT,
            template_id TEXT,
            resolved_id TEXT,
            raw_json TEXT,
            source_file TEXT,
            source_commit TEXT,
            is_active BOOLEAN NOT NULL DEFAULT TRUE,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE (source_id, kind, code)
        )
    """)
    conn.execute("""
        CREATE TABLE IF NOT EXISTS semantic_alias_reviews (
            alias_id TEXT PRIMARY KEY,
            pwls_name TEXT NOT NULL,
            measurement TEXT NOT NULL,
            scope TEXT NOT NULL DEFAULT 'global',
            status TEXT NOT NULL DEFAULT 'candidate',
            source TEXT NOT NULL,
            evidence_json TEXT,
            is_active BOOLEAN NOT NULL DEFAULT TRUE,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE (pwls_name, measurement, scope)
        )
    """)
    try:
        conn.execute("ALTER TABLE osdu_reference_values ADD COLUMN IF NOT EXISTS resolved_id TEXT")
    except Exception:
        pass
    for column, definition in (
        ("well_name", "TEXT"), ("document_kind", "TEXT"), ("evidence_status", "TEXT"),
        ("candidates_json", "TEXT"), ("staging_status", "TEXT DEFAULT 'unreviewed'"),
    ):
        try:
            conn.execute(f"ALTER TABLE inventory_documents ADD COLUMN IF NOT EXISTS {column} {definition}")
        except Exception:
            pass
    for column, definition in (("depth_from", "DOUBLE"), ("depth_to", "DOUBLE"),
                               ("depth_unit", "TEXT"), ("valid_pct", "DOUBLE")):
        try:
            conn.execute(f"ALTER TABLE inventory_semantics ADD COLUMN IF NOT EXISTS {column} {definition}")
        except Exception:
            pass
    for statement in (
        "CREATE INDEX IF NOT EXISTS idx_inventory_assets_source ON inventory_assets (source_id, is_active)",
        "CREATE INDEX IF NOT EXISTS idx_inventory_assets_kind ON inventory_assets (asset_kind, is_active)",
        "CREATE INDEX IF NOT EXISTS idx_inventory_semantics_asset ON inventory_semantics (asset_id, is_active)",
        "CREATE INDEX IF NOT EXISTS idx_semantic_crosswalk_measurement ON semantic_crosswalk (measurement_code, is_active)",
        "CREATE INDEX IF NOT EXISTS idx_osdu_reference_values_name ON osdu_reference_values (source_id, kind, name)",
        "CREATE INDEX IF NOT EXISTS idx_osdu_reference_values_code ON osdu_reference_values (source_id, kind, code)",
        "CREATE INDEX IF NOT EXISTS idx_inventory_manifests_source ON inventory_manifests (source_id, is_active)",
        "CREATE INDEX IF NOT EXISTS idx_inventory_document_candidates_well ON inventory_document_candidates (well_name, candidate_type, is_active)",
        "CREATE INDEX IF NOT EXISTS idx_inventory_briefings_source ON inventory_briefings (source_id, is_active)",
    ):
        conn.execute(statement)
