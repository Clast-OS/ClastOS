"""Project service — re-exports from split modules."""
from .project_init import initialize_project_folder, update_project_settings
from .project_metadata import get_project_metadata, discover_projects, open_project, cleanup_empty_curves, cleanup_empty_datasets
from .project_entities import (
    get_wells_with_datasets, soft_delete_well, hard_delete_dataset,
    hard_delete_curve, delete_text_curve_row, get_text_curve_rows,
    get_current_user, get_project_id_and_name, list_trash_items,
    purge_trash, restore_trash_item,
)

__all__ = [
    "initialize_project_folder", "update_project_settings",
    "get_project_metadata", "discover_projects", "open_project",
    "cleanup_empty_curves", "cleanup_empty_datasets",
    "get_wells_with_datasets", "soft_delete_well", "hard_delete_dataset",
    "hard_delete_curve", "delete_text_curve_row", "get_text_curve_rows",
    "get_current_user", "get_project_id_and_name", "list_trash_items",
    "purge_trash", "restore_trash_item",
]
