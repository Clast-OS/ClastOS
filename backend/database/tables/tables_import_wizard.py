"""Layer 1 — ImportWizard discrete-data schema.

RCA / SCAL / correction_log / file_fingerprints. These tables are governed
by ImportWizard_Specs.md v1.5 and are an explicit carve-out from the
7-column curve_data rule (see AGENTS.md §Data Model Rules).

Every table that holds a numeric measurement column carries a companion
`measurement_refs` JSON column that records, per source column, the PWLS
property GUID, the resolved internal measurement code, the unit origin,
and the resolver confidence. This is the audit trail backbone.
"""
from __future__ import annotations


def create_import_wizard_tables(conn) -> None:
    """Create every ImportWizard discrete-data table. Idempotent."""

    # --- RCA basic properties -----------------------------------------
    conn.execute("""
        CREATE TABLE IF NOT EXISTS rca_basic_properties (
            id TEXT PRIMARY KEY,
            dataset_id TEXT NOT NULL REFERENCES datasets(dataset_id),
            well_id TEXT REFERENCES wells(well_id),
            sample_number TEXT,
            depth DOUBLE,
            depth_original DOUBLE,
            unit_original TEXT,
            net_confining_stress DOUBLE,
            klinkenberg_perm DOUBLE,
            klinkenberg_perm_orig DOUBLE,
            air_perm DOUBLE,
            air_perm_orig DOUBLE,
            brine_perm DOUBLE,
            porosity DOUBLE,
            grain_density DOUBLE,
            length_cm DOUBLE,
            diameter_cm DOUBLE,
            area_cm2 DOUBLE,
            pore_volume_cm3 DOUBLE,
            plug_type TEXT,
            stratigraphic_unit TEXT,
            comments TEXT,
            measurement_refs TEXT,
            quality_flag TEXT NOT NULL DEFAULT 'ok',
            is_active BOOLEAN NOT NULL DEFAULT TRUE,
            dataset_version INTEGER NOT NULL DEFAULT 1,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)

    # --- SCAL relative permeability -----------------------------------
    conn.execute("""
        CREATE TABLE IF NOT EXISTS scal_relative_permeability (
            id TEXT PRIMARY KEY,
            dataset_id TEXT NOT NULL REFERENCES datasets(dataset_id),
            well_id TEXT REFERENCES wells(well_id),
            sample_number TEXT,
            sample_depth DOUBLE,
            sample_depth_original DOUBLE,
            unit_original TEXT,
            temperature_c DOUBLE,
            pore_pressure_psi DOUBLE,
            net_confining_stress_psi DOUBLE,
            porosity DOUBLE,
            klinkenberg_perm_md DOUBLE,
            initial_brine_sat DOUBLE,
            specific_perm_brine_md DOUBLE,
            co2_saturation DOUBLE,
            co2_brine_kr_ratio DOUBLE,
            kr_co2 DOUBLE,
            kr_brine DOUBLE,
            fractional_flow_co2 DOUBLE,
            co2_recovery_pore_space DOUBLE,
            co2_recovery_gip DOUBLE,
            method TEXT NOT NULL DEFAULT 'unknown',
            direction TEXT NOT NULL DEFAULT 'unknown',
            fluid_system TEXT NOT NULL DEFAULT 'unknown',
            measurement_refs TEXT,
            quality_flag TEXT NOT NULL DEFAULT 'ok',
            is_active BOOLEAN NOT NULL DEFAULT TRUE,
            dataset_version INTEGER NOT NULL DEFAULT 1,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)

    # --- SCAL capillary / MICP curves ---------------------------------
    conn.execute("""
        CREATE TABLE IF NOT EXISTS scal_curve_data (
            id TEXT PRIMARY KEY,
            dataset_id TEXT NOT NULL REFERENCES datasets(dataset_id),
            well_id TEXT REFERENCES wells(well_id),
            sample_id TEXT,
            injection_pressure_psia DOUBLE,
            mercury_saturation_vp DOUBLE,
            equiv_water_saturation_vp DOUBLE,
            pore_throat_radius_microns DOUBLE,
            norm_pore_size_dist_fn DOUBLE,
            j_function DOUBLE,
            norm_perm_dist_fn DOUBLE,
            height_above_fwl_m DOUBLE,
            measurement_refs TEXT,
            quality_flag TEXT NOT NULL DEFAULT 'ok',
            is_active BOOLEAN NOT NULL DEFAULT TRUE,
            dataset_version INTEGER NOT NULL DEFAULT 1,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)

    # --- long-tail sidecars -------------------------------------------
    conn.execute("""
        CREATE TABLE IF NOT EXISTS rca_extra_measurements (
            id TEXT PRIMARY KEY,
            basic_row_id TEXT REFERENCES rca_basic_properties(id),
            measurement TEXT NOT NULL,
            value DOUBLE,
            unit_original TEXT,
            unit_canonical TEXT,
            pwls_guid TEXT,
            source_column TEXT
        )
    """)
    conn.execute("""
        CREATE TABLE IF NOT EXISTS scal_extra_measurements (
            id TEXT PRIMARY KEY,
            dataset_id TEXT REFERENCES datasets(dataset_id),
            well_id TEXT REFERENCES wells(well_id),
            measurement TEXT NOT NULL,
            value DOUBLE,
            unit_original TEXT,
            unit_canonical TEXT,
            pwls_guid TEXT,
            source_column TEXT
        )
    """)

    # --- correction / fingerprinting ----------------------------------
    conn.execute("""
        CREATE TABLE IF NOT EXISTS correction_log (
            id TEXT PRIMARY KEY,
            scope TEXT NOT NULL,
            entity_id TEXT,
            file_hash TEXT,
            original_type TEXT,
            corrected_type TEXT,
            original_columns TEXT,
            corrected_columns TEXT,
            confidence_at_import DOUBLE,
            corrected_by TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)
    conn.execute("""
        CREATE TABLE IF NOT EXISTS file_fingerprints (
            id TEXT PRIMARY KEY,
            structural_hash TEXT NOT NULL UNIQUE,
            content_hash TEXT,
            dataset_type TEXT NOT NULL,
            column_mapping TEXT NOT NULL,
            import_count INTEGER DEFAULT 1,
            last_used TIMESTAMP,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)
