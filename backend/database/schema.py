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
    create_depth_gaps_table, create_deviation_surveys_table,
    create_deviation_survey_data_table, create_formation_tops_table,
    create_vault_files_table, create_audit_log_table,
    create_workflows_table, create_canvas_documents_table,
    create_workflow_instances_table, create_workflow_executions_table,
    create_workflow_runs_table, seed_null_values, seed_curve_ranges,
    seed_display_defaults, seed_critical_aliases,
    create_zone_tables,
)

def init_schema(conn: duckdb.DuckDBPyConnection) -> None:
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

    # Zone System
    create_zone_tables(conn)

    # Seed Data
    seed_null_values(conn)
    seed_curve_ranges(conn)
    seed_display_defaults(conn)
    seed_critical_aliases(conn)

__all__ = ["init_schema"]
