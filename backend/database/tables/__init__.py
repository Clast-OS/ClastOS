"""Database table definitions."""

from .users import create_users_table, seed_system_user
from .projects import (
    create_projects_table,
    create_project_sessions_table,
    create_wells_table,
    create_datasets_table,
)
from .curves import (
    create_aliases_table,
    create_pwls_properties_table,
    create_curve_display_defaults_table,
    create_null_value_registry_table,
    create_curve_type_ranges_table,
    create_curves_table,
)
from .curve_data import (
    create_curve_data_table,
    create_text_curve_data_table,
    create_depth_gaps_table,
)
from .tables_waveforms import create_waveform_channels_table
from .deviation_surveys import (
    create_deviation_surveys_table,
    create_deviation_survey_data_table,
)
from .formation_tops import create_formation_tops_table
from .vault_audit import create_vault_files_table, create_audit_log_table
from .workflows import (
    create_workflows_table,
    create_canvas_documents_table,
    create_workflow_instances_table,
    create_workflow_executions_table,
    create_workflow_runs_table,
    create_regressor_models_table,
)
from .workflow_run_records import create_workflow_run_records_table
from .tables_catalog import create_catalog_tables
from .tables_inventory import create_inventory_tables
from .tables_import_wizard import create_import_wizard_tables
from .seed_functions import (
    seed_null_values,
    seed_curve_ranges,
    seed_display_defaults,
    seed_critical_aliases,
)
from .zones import create_zone_tables
from .capillary_pressure import (
    create_cp_datasets_table,
    create_cp_samples_table,
    create_cp_points_table,
)

__all__ = [
    # Table creators
    "create_users_table",
    "create_projects_table",
    "create_project_sessions_table",
    "create_wells_table",
    "create_datasets_table",
    "create_aliases_table",
    "create_pwls_properties_table",
    "create_curve_display_defaults_table",
    "create_null_value_registry_table",
    "create_curve_type_ranges_table",
    "create_curves_table",
    "create_curve_data_table",
    "create_text_curve_data_table",
    "create_depth_gaps_table",
    "create_waveform_channels_table",
    "create_deviation_surveys_table",
    "create_deviation_survey_data_table",
    "create_formation_tops_table",
    "create_vault_files_table",
    "create_audit_log_table",
    "create_workflows_table",
    "create_canvas_documents_table",
    "create_workflow_instances_table",
    "create_workflow_executions_table",
    "create_workflow_runs_table",
    "create_regressor_models_table",
    "create_workflow_run_records_table",
    "create_catalog_tables",
    "create_inventory_tables",
    "create_import_wizard_tables",
    # Seed functions
    "seed_system_user",
    "seed_null_values",
    "seed_curve_ranges",
    "seed_display_defaults",
    "seed_critical_aliases",
    # Zone System
    "create_zone_tables",
    # Capillary Pressure
    "create_cp_datasets_table",
    "create_cp_samples_table",
    "create_cp_points_table",
]
