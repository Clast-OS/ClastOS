import duckdb
import uuid
from datetime import datetime

DISPLAY_DEFAULTS_SEED = [
    ("gamma_ray", "Gamma Ray", "#10B981", 0, 150, "linear", False, 3, "gamma_ray", "GAPI", '["#10B981","#34D399","#6EE7B7","#A7F3D0","#D1FAE5"]', "Total gamma ray"),
    ("computed_gamma_ray", "Computed GR", "#059669", 0, 150, "linear", False, 3, "gamma_ray", "GAPI", '["#059669","#10B981","#34D399","#6EE7B7","#A7F3D0"]', "Computed gamma ray (thorium+potassium only)"),
    ("spectral_gr_thorium", "Thorium", "#6EE7B7", 0, 30, "linear", False, 2, "gamma_ray", "PPM", '["#6EE7B7","#A7F3D0","#D1FAE5"]', "Thorium from spectral GR"),
    ("spectral_gr_uranium", "Uranium", "#34D399", 0, 10, "linear", False, 2, "gamma_ray", "PPM", '["#34D399","#6EE7B7","#A7F3D0"]', "Uranium from spectral GR"),
    ("spectral_gr_potassium", "Potassium", "#A7F3D0", 0, 5, "linear", False, 2, "gamma_ray", "%", '["#A7F3D0","#D1FAE5"]', "Potassium from spectral GR"),
    ("bulk_density", "Bulk Density", "#F59E0B", 1.95, 2.95, "linear", False, 3, "density_neutron", "G/CC", '["#F59E0B","#FBBF24","#FCD34D"]', "Formation bulk density"),
    ("photoelectric_factor", "Photoelectric", "#EC4899", 0, 10, "linear", False, 2, "density_neutron", "B/E", '["#EC4899","#F472B6","#FBCFE8"]', "Photoelectric absorption factor"),
    ("neutron_porosity", "Neutron Porosity", "#3B82F6", -0.15, 0.45, "linear", False, 3, "density_neutron", "V/V", '["#3B82F6","#60A5FA","#93C5FD"]', "Neutron porosity — Forward scale"),
    ("deep_resistivity", "Deep Resistivity", "#EF4444", 0.2, 2000, "log", False, 3, "resistivity", "OHMM", '["#EF4444"]', "Deep resistivity — deepest investigation"),
    ("medium_resistivity", "Medium Resistivity", "#F97316", 0.2, 2000, "log", False, 3, "resistivity", "OHMM", '["#F97316"]', "Medium resistivity"),
    ("shallow_resistivity", "Shallow Resistivity", "#EAB308", 0.2, 2000, "log", False, 3, "resistivity", "OHMM", '["#EAB308"]', "Shallow resistivity"),
    ("microspherical_resistivity", "Micro Resistivity", "#84CC16", 0.2, 2000, "log", False, 2, "resistivity", "OHMM", '["#84CC16"]', "Micro resistivity — shallowest invasion"),
    ("flushed_zone_resistivity", "Flushed Zone Res", "#22C55E", 0.2, 2000, "log", False, 2, "resistivity", "OHMM", '["#22C55E"]', "Flushed zone resistivity Rxo"),
    ("true_resistivity", "True Resistivity", "#EF4444", 0.2, 2000, "log", False, 3, "resistivity", "OHMM", '["#EF4444"]', "True formation resistivity Rt"),
    ("compressional_slowness", "Sonic DT", "#8B5CF6", 140, 40, "linear", True, 3, "sonic", "US/F", '["#8B5CF6","#A78BFA","#C4B5FD"]', "Compressional slowness — REVERSED scale by convention"),
    ("shear_slowness", "Sonic DTS", "#A78BFA", 240, 40, "linear", True, 3, "sonic", "US/F", '["#A78BFA","#C4B5FD","#DDD6FE"]', "Shear slowness — REVERSED scale by convention"),
    ("caliper", "Caliper", "#94A3B8", 6, 16, "linear", False, 2, "caliper", "IN", '["#94A3B8","#CBD5E1","#E2E8F0"]', "Borehole caliper"),
    ("bit_size", "Bit Size", "#64748B", 6, 16, "linear", False, 2, "caliper", "IN", '["#64748B","#94A3B8"]', "Drill bit size — reference line on caliper"),
    ("spontaneous_potential", "SP", "#06B6D4", -100, 50, "linear", False, 2, "sp", "MV", '["#06B6D4","#22D3EE","#67E8F9"]', "Spontaneous potential"),
    ("temperature", "Temperature", "#F43F5E", 0, 200, "linear", False, 2, "other", "DEGC", '["#F43F5E","#FB7185","#FECDD3"]', "Borehole temperature"),
    ("formation_density_correction", "Density Correction", "#FDE68A", -0.2, 0.2, "linear", False, 2, "density_neutron", "G/CC", '["#FDE68A"]', "Density correction DRHO"),
]

CRITICAL_ALIASES = [
    ("GR", "gamma_ray", "gamma_ray"),
    ("GRD", "gamma_ray", "gamma_ray"),
    ("GRC", "gamma_ray", "gamma_ray"),
    ("CGR", "computed_gamma_ray", "computed_gamma_ray"),
    ("SGR", "computed_gamma_ray", "computed_gamma_ray"),
    ("HSGR", "computed_gamma_ray", "computed_gamma_ray"),
    ("RHOB", "bulk_density", "bulk_density"),
    ("RHOZ", "bulk_density", "bulk_density"),
    ("DEN", "bulk_density", "bulk_density"),
    ("ZDEN", "bulk_density", "bulk_density"),
    ("BDCF", "bulk_density", "bulk_density"),
    ("NPHI", "neutron_porosity", "neutron_porosity"),
    ("TNPH", "neutron_porosity", "neutron_porosity"),
    ("NEU", "neutron_porosity", "neutron_porosity"),
    ("PHIN", "neutron_porosity", "neutron_porosity"),
    ("CNCF", "neutron_porosity", "neutron_porosity"),
    ("RT", "true_resistivity", "true_resistivity"),
    ("RDEP", "deep_resistivity", "deep_resistivity"),
    ("ILD", "deep_resistivity", "deep_resistivity"),
    ("LLD", "deep_resistivity", "deep_resistivity"),
    ("AT90", "deep_resistivity", "deep_resistivity"),
    ("RMED", "medium_resistivity", "medium_resistivity"),
    ("ILM", "medium_resistivity", "medium_resistivity"),
    ("LLS", "medium_resistivity", "medium_resistivity"),
    ("AT60", "medium_resistivity", "medium_resistivity"),
    ("RSHA", "shallow_resistivity", "shallow_resistivity"),
    ("SFL", "shallow_resistivity", "shallow_resistivity"),
    ("AT30", "shallow_resistivity", "shallow_resistivity"),
    ("MSFL", "microspherical_resistivity", "microspherical_resistivity"),
    ("RXOZ", "flushed_zone_resistivity", "flushed_zone_resistivity"),
    ("DT", "compressional_slowness", "compressional_slowness"),
    ("AC", "compressional_slowness", "compressional_slowness"),
    ("DTC", "compressional_slowness", "compressional_slowness"),
    ("DTCO", "compressional_slowness", "compressional_slowness"),
    ("DTS", "shear_slowness", "shear_slowness"),
    ("DTSM", "shear_slowness", "shear_slowness"),
    ("CALI", "caliper", "caliper"),
    ("CAL", "caliper", "caliper"),
    ("C1", "caliper", "caliper"),
    ("C2", "caliper", "caliper"),
    ("PE", "photoelectric_factor", "photoelectric_factor"),
    ("PEF", "photoelectric_factor", "photoelectric_factor"),
    ("SP", "spontaneous_potential", "spontaneous_potential"),
    ("DRHO", "formation_density_correction", "formation_density_correction"),
    ("HDRA", "formation_density_correction", "formation_density_correction"),
]

def init_schema(conn: duckdb.DuckDBPyConnection) -> None:
    """Initializes the complete ClastOS database schema."""
    
    # 1. users
    conn.execute("""
        CREATE TABLE IF NOT EXISTS users (
            user_id TEXT PRIMARY KEY,
            username TEXT NOT NULL,
            machine_name TEXT NOT NULL,
            role TEXT NOT NULL, -- admin, interpreter, reviewer, viewer
            created_date TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            last_active TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            is_active BOOLEAN NOT NULL DEFAULT TRUE
        )
    """)

    # 1a. System user for automated actions
    conn.execute("""
        INSERT OR IGNORE INTO users (user_id, username, machine_name, role, is_active)
        VALUES ('SYSTEM', 'SYSTEM', 'SYSTEM', 'admin', TRUE)
    """)

    # 2. projects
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

    # 3. project_sessions
    conn.execute("""
        CREATE TABLE IF NOT EXISTS project_sessions (
            session_id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL REFERENCES users(user_id),
            opened_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            last_heartbeat TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            closed_at TIMESTAMP,
            mode TEXT NOT NULL, -- read_write, read_only
            machine_name TEXT NOT NULL
        )
    """)

    # 4. wells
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

    # 5. datasets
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
            depth_type TEXT NOT NULL, -- MD or TVD
            source_file_id TEXT, -- FK to vault_files added later
            date_loaded TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            loaded_by TEXT NOT NULL REFERENCES users(user_id),
            notes TEXT,
            is_active BOOLEAN NOT NULL DEFAULT TRUE
        )
    """)

    # 6. aliases
    conn.execute("""
        CREATE TABLE IF NOT EXISTS aliases (
            alias_id TEXT PRIMARY KEY,
            original_name TEXT NOT NULL,
            mnemonic TEXT,
            standard_mnemonic TEXT NOT NULL,
            pwls_property_id TEXT,
            pwls_tool_class TEXT,
            quantity_type TEXT,
            confidence TEXT NOT NULL, -- high, medium, low
            source TEXT NOT NULL, -- pwls, user_defined, community, file_declared
            pwls_version TEXT,
            added_by TEXT REFERENCES users(user_id),
            added_date TIMESTAMP,
            notes TEXT
        )
    """)
    conn.execute("ALTER TABLE aliases ADD COLUMN IF NOT EXISTS mnemonic TEXT")
    conn.execute("ALTER TABLE aliases ADD COLUMN IF NOT EXISTS quantity_type TEXT")
    conn.execute("UPDATE aliases SET mnemonic = COALESCE(mnemonic, original_name)")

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

    # 7. null_value_registry
    conn.execute("""
        CREATE TABLE IF NOT EXISTS null_value_registry (
            registry_id TEXT PRIMARY KEY,
            value DOUBLE NOT NULL,
            label TEXT NOT NULL,
            source TEXT NOT NULL, -- builtin, file_declared, user_defined
            confidence TEXT NOT NULL, -- high, medium, low
            curve_type TEXT,
            project_id TEXT REFERENCES projects(project_id),
            added_by TEXT REFERENCES users(user_id),
            notes TEXT
        )
    """)

    # 8. curve_type_ranges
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

    # 9. curves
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

    # 10. curve_data
    conn.execute("""
    CREATE TABLE IF NOT EXISTS curve_data (
        curve_id TEXT NOT NULL REFERENCES curves(curve_id),
        depth DOUBLE NOT NULL,
        depth_original DOUBLE NOT NULL,
        value DOUBLE,
        value_original DOUBLE,
        unit_original TEXT NOT NULL,
        quality_flag INTEGER NOT NULL,
        PRIMARY KEY (curve_id, depth)
    )
    """)

    # 10b. text_curve_data (for text-based logs like comments, formations, etc.)
    conn.execute("""
    CREATE TABLE IF NOT EXISTS text_curve_data (
        curve_id TEXT NOT NULL REFERENCES curves(curve_id),
        depth DOUBLE NOT NULL,
        value TEXT,
        quality_flag INTEGER DEFAULT 0,
        PRIMARY KEY (curve_id, depth)
    )
    """)

    # 11. depth_gaps
    conn.execute("""
        CREATE TABLE IF NOT EXISTS depth_gaps (
            gap_id TEXT PRIMARY KEY,
            curve_id TEXT NOT NULL REFERENCES curves(curve_id),
            depth_from DOUBLE NOT NULL,
            depth_to DOUBLE NOT NULL,
            gap_type TEXT NOT NULL, -- no_data, below_resolution, tool_off
            detected_on_load BOOLEAN NOT NULL DEFAULT TRUE,
            notes TEXT
        )
    """)

    # 12. deviation_surveys
    conn.execute("""
        CREATE TABLE IF NOT EXISTS deviation_surveys (
            survey_id TEXT PRIMARY KEY,
            well_id TEXT NOT NULL REFERENCES wells(well_id),
            survey_name TEXT NOT NULL,
            survey_type TEXT NOT NULL,
            survey_date DATE,
            is_primary BOOLEAN NOT NULL DEFAULT FALSE,
            source_file_id TEXT -- FK to vault_files added later
        )
    """)

    # 13. deviation_survey_data
    conn.execute("""
        CREATE TABLE IF NOT EXISTS deviation_survey_data (
            survey_id TEXT NOT NULL REFERENCES deviation_surveys(survey_id),
            md DOUBLE NOT NULL,
            md_original DOUBLE NOT NULL,
            inclination DOUBLE NOT NULL,
            azimuth DOUBLE NOT NULL,
            tvd DOUBLE NOT NULL,
            tvd_original DOUBLE NOT NULL,
            northing DOUBLE NOT NULL,
            easting DOUBLE NOT NULL,
            unit_original TEXT NOT NULL -- 'ft' or 'm'
        )
    """)

    # 14. formation_tops
    conn.execute("""
        CREATE TABLE IF NOT EXISTS formation_tops (
            top_id TEXT PRIMARY KEY,
            well_id TEXT NOT NULL REFERENCES wells(well_id),
            formation_name TEXT NOT NULL,
            top_depth_md DOUBLE NOT NULL,
            top_depth_tvd DOUBLE,
            base_depth_md DOUBLE,
            base_depth_tvd DOUBLE,
            group_name TEXT,
            age TEXT,
            lithology TEXT,
            interpreter TEXT NOT NULL REFERENCES users(user_id),
            interpretation_date DATE NOT NULL,
            confidence TEXT, -- high, medium, low
            method TEXT,
            notes TEXT,
            version_number INTEGER NOT NULL DEFAULT 1,
            is_active BOOLEAN NOT NULL DEFAULT TRUE
        )
    """)

    # 15. vault_files
    conn.execute("""
        CREATE TABLE IF NOT EXISTS vault_files (
            file_id TEXT PRIMARY KEY,
            well_id TEXT REFERENCES wells(well_id),
            file_name TEXT NOT NULL,
            file_path TEXT NOT NULL,
            file_type TEXT NOT NULL,
            file_size_bytes INTEGER NOT NULL,
            checksum_sha256 TEXT NOT NULL,
            date_loaded TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            loaded_by TEXT NOT NULL REFERENCES users(user_id),
            source_system TEXT,
            is_verified BOOLEAN NOT NULL DEFAULT FALSE,
            last_verified TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            notes TEXT
        )
    """)

    # 16. audit_log
    conn.execute("""
        CREATE TABLE IF NOT EXISTS audit_log (
            log_id TEXT PRIMARY KEY,
            timestamp TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            user_id TEXT NOT NULL REFERENCES users(user_id),
            username TEXT NOT NULL,
            action_type TEXT NOT NULL,
            object_type TEXT NOT NULL,
            object_id TEXT NOT NULL,
            object_name TEXT NOT NULL,
            description TEXT NOT NULL,
            parameters TEXT, -- JSON
            before_value TEXT, -- JSON
            after_value TEXT, -- JSON
            workflow_id TEXT,
            agent_action BOOLEAN NOT NULL DEFAULT FALSE,
            agent_confidence DOUBLE
        )
    """)

    # 17. workflows

    # 17. workflows
    conn.execute("""
        CREATE TABLE IF NOT EXISTS workflows (
            workflow_id TEXT PRIMARY KEY,
            project_id TEXT NOT NULL REFERENCES projects(project_id),
            workflow_name TEXT NOT NULL,
            description TEXT,
            created_by TEXT NOT NULL REFERENCES users(user_id),
            created_date TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            last_modified TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            is_template BOOLEAN NOT NULL DEFAULT FALSE,
            definition TEXT NOT NULL, -- JSON
            version_number INTEGER NOT NULL DEFAULT 1
        )
    """)

    # 18. canvas_documents
    conn.execute("""
        CREATE TABLE IF NOT EXISTS canvas_documents (
            canvas_id TEXT PRIMARY KEY,
            project_id TEXT NOT NULL REFERENCES projects(project_id),
            name TEXT NOT NULL,
            canvas_json TEXT NOT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            is_active BOOLEAN NOT NULL DEFAULT TRUE
        )
    """)

    # 19. workflow_instances
    conn.execute("""
        CREATE TABLE IF NOT EXISTS workflow_instances (
            workflow_id TEXT PRIMARY KEY,
            project_id TEXT NOT NULL REFERENCES projects(project_id),
            name TEXT NOT NULL,
            workflow_json TEXT NOT NULL,
            scope TEXT NOT NULL, -- project / global
            template_only BOOLEAN NOT NULL DEFAULT FALSE,
            last_run_at TIMESTAMP,
            last_run_by TEXT,
            created_by TEXT NOT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            status TEXT NOT NULL -- draft / ready / running / complete / error
        )
    """)

    # 20. workflow_executions
    conn.execute("""
        CREATE TABLE IF NOT EXISTS workflow_executions (
            execution_id TEXT PRIMARY KEY,
            workflow_id TEXT NOT NULL REFERENCES workflow_instances(workflow_id),
            started_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            completed_at TIMESTAMP,
            run_by TEXT NOT NULL,
            scope_json TEXT NOT NULL,
            result_json TEXT NOT NULL,
            status TEXT NOT NULL, -- running / complete / partial / failed
            triggered_by TEXT NOT NULL -- user / agent / scheduled
        )
    """)

    # 21. workflow_runs
    conn.execute("""
        CREATE TABLE IF NOT EXISTS workflow_runs (
            run_id TEXT PRIMARY KEY,
            workflow_id TEXT NOT NULL REFERENCES workflows(workflow_id),
            well_id TEXT NOT NULL REFERENCES wells(well_id),
            run_by TEXT NOT NULL REFERENCES users(user_id),
            run_date TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            status TEXT NOT NULL, -- running, completed, failed, cancelled
            parameters_used TEXT NOT NULL, -- JSON
            output_curve_ids TEXT, -- JSON array
            duration_seconds DOUBLE,
            error_message TEXT
        )
    """)

    # Seed data
    _seed_null_values(conn)
    _seed_curve_ranges(conn)
    _seed_display_defaults(conn)
    _seed_critical_aliases(conn)

def _seed_null_values(conn: duckdb.DuckDBPyConnection) -> None:
    builtin_nulls = [
        (-9999.25, "LAS standard", "builtin", "high"),
        (-9999, "Truncated LAS null", "builtin", "high"),
        (-999.25, "Service company alt", "builtin", "medium"),
        (-999, "Short null", "builtin", "medium"),
        (-32768, "Legacy integer null", "builtin", "medium"),
        (9999, "Positive null", "builtin", "low"),
        (999, "Short positive null", "builtin", "low"),
        (1e30, "Scientific null", "builtin", "medium"),
        (-1e30, "Negative sci null", "builtin", "medium"),
    ]
    
    for val, label, source, conf in builtin_nulls:
        # Check if already exists to avoid duplication
        exists = conn.execute("SELECT 1 FROM null_value_registry WHERE value = ? AND label = ?", [val, label]).fetchone()
        if not exists:
            conn.execute("""
                INSERT INTO null_value_registry (registry_id, value, label, source, confidence)
                VALUES (?, ?, ?, ?, ?)
            """, [str(uuid.uuid4()), val, label, source, conf])

def _seed_curve_ranges(conn: duckdb.DuckDBPyConnection) -> None:
    builtin_ranges = [
        ('GR', 0, 500, 0, 200, 'gAPI'),
        ('RHOB', 1.0, 3.5, 1.8, 3.0, 'g/cm3'),
        ('NPHI', -0.15, 1.0, -0.05, 0.45, 'v/v'),
        ('RT', 0.01, 1e5, 0.1, 1000, 'ohm.m'),
        ('DT', 40, 240, 50, 140, 'us/ft'),
        ('CALI', 4, 30, 6, 16, 'in'),
        ('PE', 0, 20, 1, 8, 'b/e'),
    ]
    
    for ctype, min_p, max_p, min_t, max_t, unit in builtin_ranges:
        exists = conn.execute("SELECT 1 FROM curve_type_ranges WHERE curve_type = ?", [ctype]).fetchone()
        if not exists:
            conn.execute("""
                INSERT INTO curve_type_ranges (curve_type, min_physical, max_physical, min_typical, max_typical, unit)
                VALUES (?, ?, ?, ?, ?, ?)
            """, [ctype, min_p, max_p, min_t, max_t, unit])


def _seed_display_defaults(conn: duckdb.DuckDBPyConnection) -> None:
    for row in DISPLAY_DEFAULTS_SEED:
        conn.execute(
            """
            INSERT OR IGNORE INTO curve_display_defaults (
                quantity_type, display_name, color_hex, scale_min, scale_max,
                scale_type, scale_reversed, track_width, overlay_group,
                unit_preferred, palette_json, description
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            list(row),
        )

        conn.execute(
            """
            INSERT OR IGNORE INTO pwls_properties (
                property_id, property_name, quantity_type, base_unit, description, last_synced
            )
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            [
                row[0],
                row[1],
                row[0],
                row[9],
                row[11],
                datetime.utcnow(),
            ],
        )


def _seed_critical_aliases(conn: duckdb.DuckDBPyConnection) -> None:
    for mnemonic, pwls_property_id, quantity_type in CRITICAL_ALIASES:
        alias_id = str(uuid.uuid5(uuid.NAMESPACE_URL, f"clastos:alias:{mnemonic}"))
        conn.execute(
            """
            INSERT OR IGNORE INTO aliases (
                alias_id, original_name, mnemonic, standard_mnemonic, pwls_property_id,
                pwls_tool_class, quantity_type, confidence, source, added_by, added_date, notes
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, 'high', 'pwls', 'SYSTEM', ?, ?)
            """,
            [
                alias_id,
                mnemonic,
                mnemonic,
                mnemonic,
                pwls_property_id,
                quantity_type,
                quantity_type,
                datetime.utcnow(),
                "Critical display-default alias bootstrap",
            ],
        )
