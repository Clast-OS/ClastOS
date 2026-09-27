"""Ontology registry: object types, link types, interfaces.

Static manifest only. No database access here. Backing tables stay the
source of truth; this file names the concepts the API, agent, and
workflows share.
"""
from __future__ import annotations

OBJECT_TYPES: dict[str, dict[str, object]] = {
    "project": {
        "label": "Project",
        "backing_table": "projects",
        "id_field": "project_id",
        "interfaces": [],
        "description": "Self-contained project folder unit.",
    },
    "well": {
        "label": "Well",
        "backing_table": "wells",
        "id_field": "well_id",
        "interfaces": [],
        "description": "Borehole with datasets and interpretations.",
    },
    "dataset": {
        "label": "Dataset",
        "backing_table": "datasets",
        "id_field": "dataset_id",
        "interfaces": [],
        "description": "One logging run or interpretation group in a well.",
    },
    "curve": {
        "label": "Curve",
        "backing_table": "curves",
        "id_field": "curve_id",
        "interfaces": ["DepthIndexed", "Measurable"],
        "description": "Depth-indexed measurement channel.",
    },
    "formation_top": {
        "label": "Formation top",
        "backing_table": "formation_tops",
        "id_field": "top_id",
        "interfaces": ["Interpretable"],
        "description": "Stratigraphic pick in a well.",
    },
    "zone_dataset": {
        "label": "Zonation",
        "backing_table": "zone_datasets",
        "id_field": "id",
        "interfaces": ["Interpretable"],
        "description": "Named zonation with depth-bounded slots.",
    },
    "vault_file": {
        "label": "Vault file",
        "backing_table": "vault_files",
        "id_field": "file_id",
        "interfaces": [],
        "description": "Immutable source file in the vault.",
    },
    "workflow": {
        "label": "Workflow",
        "backing_table": "workflows",
        "id_field": "workflow_id",
        "interfaces": [],
        "description": "Saved computation graph definition.",
    },
}

LINK_TYPES: list[dict[str, str]] = [
    {
        "name": "well-has-dataset",
        "from_type": "well",
        "to_type": "dataset",
        "description": "Dataset belongs to one well.",
    },
    {
        "name": "dataset-has-curve",
        "from_type": "dataset",
        "to_type": "curve",
        "description": "Curve belongs to one dataset.",
    },
    {
        "name": "curve-derived-from-curve",
        "from_type": "curve",
        "to_type": "curve",
        "description": "Versioned lineage via parent_curve_id.",
    },
    {
        "name": "well-has-formation-top",
        "from_type": "well",
        "to_type": "formation_top",
        "description": "Top pick belongs to one well.",
    },
    {
        "name": "well-has-zone-dataset",
        "from_type": "well",
        "to_type": "zone_dataset",
        "description": "Zonation belongs to one well.",
    },
]

INTERFACES: dict[str, dict[str, object]] = {
    "DepthIndexed": {
        "description": "Rows addressable by measured depth.",
        "members": ["curve"],
    },
    "Measurable": {
        "description": "Carries a PWLS-backed measurement identity.",
        "members": ["curve"],
    },
    "Interpretable": {
        "description": "Human or agent interpretation with confidence.",
        "members": ["formation_top", "zone_dataset"],
    },
}


def list_object_types() -> list[dict[str, object]]:
    """Return the registered object types as JSON-safe records."""
    return [{"name": name, **spec} for name, spec in OBJECT_TYPES.items()]
