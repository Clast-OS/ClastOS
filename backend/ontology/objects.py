"""Ontology single-object readers. Project-scoped, active-only."""
from __future__ import annotations

import duckdb

from services.curve_family import resolve_family

from .models import OntologyObject


def get_well(
    conn: duckdb.DuckDBPyConnection, project_id: str, well_id: str
) -> OntologyObject | None:
    """Fetch one well inside the project."""
    row = conn.execute(
        "SELECT well_id, well_name FROM wells"
        " WHERE well_id = ? AND project_id = ? AND is_active = TRUE",
        [well_id, project_id],
    ).fetchone()
    if not row:
        return None
    return {"object_type": "well", "object_id": row[0], "label": row[1], "interfaces": []}


def get_dataset(
    conn: duckdb.DuckDBPyConnection, project_id: str, dataset_id: str
) -> OntologyObject | None:
    """Fetch one dataset inside the project."""
    row = conn.execute(
        "SELECT d.dataset_id, d.dataset_name, d.well_id FROM datasets d"
        " JOIN wells w ON w.well_id = d.well_id"
        " WHERE d.dataset_id = ? AND w.project_id = ? AND d.is_active = TRUE",
        [dataset_id, project_id],
    ).fetchone()
    if not row:
        return None
    return {
        "object_type": "dataset",
        "object_id": row[0],
        "label": row[1],
        "well_id": row[2],
        "interfaces": [],
    }


def get_curve(
    conn: duckdb.DuckDBPyConnection, project_id: str, curve_id: str
) -> OntologyObject | None:
    """Fetch one curve with PWLS-first family enrichment."""
    row = conn.execute(
        "SELECT c.curve_id, c.curve_name, c.measurement, c.well_id, c.dataset_id,"
        " c.curve_group"
        " FROM curves c JOIN wells w ON w.well_id = c.well_id"
        " WHERE c.curve_id = ? AND w.project_id = ? AND c.is_active = TRUE",
        [curve_id, project_id],
    ).fetchone()
    if not row:
        return None
    return {
        "object_type": "curve",
        "object_id": row[0],
        "label": row[1],
        "measurement": row[2] or "",
        "family": resolve_family(conn, row[1]),
        "well_id": row[3],
        "dataset_id": row[4],
        "curve_group": row[5] or None,
        "interfaces": ["DepthIndexed", "Measurable"],
    }


def get_top(
    conn: duckdb.DuckDBPyConnection, project_id: str, top_id: str
) -> OntologyObject | None:
    """Fetch one formation top inside the project."""
    row = conn.execute(
        "SELECT t.top_id, t.formation_name, t.well_id FROM formation_tops t"
        " JOIN wells w ON w.well_id = t.well_id"
        " WHERE t.top_id = ? AND w.project_id = ? AND t.is_active = TRUE",
        [top_id, project_id],
    ).fetchone()
    if not row:
        return None
    return {
        "object_type": "formation_top",
        "object_id": row[0],
        "label": row[1],
        "well_id": row[2],
        "interfaces": ["Interpretable"],
    }


def get_generic(
    conn: duckdb.DuckDBPyConnection,
    object_type: str,
    object_id: str,
    table: str,
    id_col: str,
    label_col: str,
) -> OntologyObject | None:
    """Fetch from a non-project-scoped table by id."""
    row = conn.execute(
        f"SELECT {id_col}, {label_col} FROM {table} WHERE {id_col} = ?",  # noqa: S608
        [object_id],
    ).fetchone()
    if not row:
        return None
    return {"object_type": object_type, "object_id": row[0], "label": row[1], "interfaces": []}


def get_zone_dataset(
    conn: duckdb.DuckDBPyConnection, project_id: str, zone_id: str
) -> OntologyObject | None:
    """Fetch one zonation scoped to the project via its well."""
    row = conn.execute(
        "SELECT z.id, z.name, z.well_id FROM zone_datasets z"
        " JOIN wells w ON w.well_id = z.well_id"
        " WHERE z.id = ? AND w.project_id = ?",
        [zone_id, project_id],
    ).fetchone()
    if not row:
        return None
    return {
        "object_type": "zone_dataset",
        "object_id": row[0],
        "label": row[1],
        "well_id": row[2],
        "interfaces": ["Interpretable"],
    }


def get_vault_file(
    conn: duckdb.DuckDBPyConnection, project_id: str, file_id: str
) -> OntologyObject | None:
    """Fetch one vault file inside the project.

    Vault rows carry project_id (backfilled on project open for legacy
    databases), so scoping is a direct filter with no well-join fallback.
    """
    row = conn.execute(
        "SELECT file_id, file_name, well_id FROM vault_files"
        " WHERE file_id = ? AND project_id = ?",
        [file_id, project_id],
    ).fetchone()
    if not row:
        return None
    found: OntologyObject = {
        "object_type": "vault_file",
        "object_id": row[0],
        "label": row[1],
        "interfaces": [],
    }
    if row[2] is not None:
        found["well_id"] = str(row[2])
    return found


def get_workflow(
    conn: duckdb.DuckDBPyConnection, project_id: str, workflow_id: str
) -> OntologyObject | None:
    """Fetch one workflow definition inside the project."""
    row = conn.execute(
        "SELECT workflow_id, workflow_name FROM workflows"
        " WHERE workflow_id = ? AND project_id = ?",
        [workflow_id, project_id],
    ).fetchone()
    if not row:
        return None
    return {"object_type": "workflow", "object_id": row[0], "label": row[1], "interfaces": []}


def get_project(
    conn: duckdb.DuckDBPyConnection, project_id: str, object_id: str
) -> OntologyObject | None:
    """Fetch the active project itself; anything else is out of scope."""
    if object_id != project_id:
        return None
    row = conn.execute(
        "SELECT project_id, project_name FROM projects WHERE project_id = ?",
        [project_id],
    ).fetchone()
    if not row:
        return None
    return {"object_type": "project", "object_id": row[0], "label": row[1], "interfaces": []}
