"""Database schema - uses split table definitions from database.tables."""
import duckdb
from database.tables import (
    create_users_table, seed_system_user,
    create_projects_table, create_project_sessions_table,
    create_wells_table, create_datasets_table,
    create_aliases_table, create_pwls_properties_table,
    create_curve_display_defaults_table, create_null_value_registry_table,
    create_curve_type_ranges_table, create_curves_table,
    create_curve_data_table, create_text_curve_data_table,
    create_depth_gaps_table, create_waveform_channels_table,
    create_deviation_surveys_table,
    create_deviation_survey_data_table, create_formation_tops_table,
    create_vault_files_table, create_audit_log_table,
    create_workflows_table, create_canvas_documents_table,
    create_workflow_instances_table, create_workflow_executions_table,
    create_workflow_runs_table, create_workflow_run_records_table, create_catalog_tables,
    create_regressor_models_table,
    create_inventory_tables,
    create_import_wizard_tables, seed_null_values, seed_curve_ranges,
    seed_display_defaults, seed_critical_aliases,
    create_zone_tables,
    create_cp_datasets_table,
    create_cp_samples_table,
    create_cp_points_table,
)
from database.tables.proposals import create_proposal_tables
from database.tables.depth_shift_tables import create_depth_shift_tables
from database.seed_pwls import seed_internal_vocabulary, seed_pwls_catalog, seed_reviewed_aliases


def init_schema(
    conn: duckdb.DuckDBPyConnection, *, lightweight: bool = False
) -> None:
    """Initialize complete ClastOS database schema using tables package."""
    # Users
    create_users_table(conn)
    seed_system_user(conn)

    # Projects
    create_projects_table(conn)
    create_project_sessions_table(conn)

    # Wells & Datasets
    create_wells_table(conn)
    create_datasets_table(conn)

    # Curves & Aliases
    create_aliases_table(conn)
    create_pwls_properties_table(conn)
    create_curve_display_defaults_table(conn)
    create_null_value_registry_table(conn)
    create_curve_type_ranges_table(conn)
    create_curves_table(conn)

    # Curve Data
    create_curve_data_table(conn)
    create_text_curve_data_table(conn)
    create_depth_gaps_table(conn)
    create_waveform_channels_table(conn)

    # Deviation Surveys
    create_deviation_surveys_table(conn)
    create_deviation_survey_data_table(conn)

    # Formation Tops
    create_formation_tops_table(conn)

    # Vault & Audit
    create_vault_files_table(conn)
    create_audit_log_table(conn)

    # Workflows
    create_workflows_table(conn)
    create_canvas_documents_table(conn)
    create_workflow_instances_table(conn)
    create_workflow_executions_table(conn)
    create_workflow_runs_table(conn)
    create_workflow_run_records_table(conn)
    create_regressor_models_table(conn)

    # Layer 0 / Layer 1 — semantic backbone + ImportWizard schema
    create_catalog_tables(conn)
    create_import_wizard_tables(conn)
    create_inventory_tables(conn)

    # Capillary pressure
    create_cp_datasets_table(conn)
    create_cp_samples_table(conn)
    create_cp_points_table(conn)
    create_depth_shift_tables(conn)

    # Zone System
    create_zone_tables(conn)

    # Agent proposal queue (external workspaces + panel)
    create_proposal_tables(conn)

    # Seed Data
    seed_null_values(conn)
    seed_curve_ranges(conn)
    seed_display_defaults(conn)
    seed_critical_aliases(conn)

    # PWLS-backed semantic backbone
    if not lightweight:
        seed_pwls_catalog(conn)
        seed_reviewed_aliases(conn)
    seed_internal_vocabulary(conn)


__all__ = ["init_schema"]
