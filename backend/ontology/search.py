"""Ontology search. Every branch is project-scoped.

Tables without a project column are scoped through their well join
(formation_tops, zone_datasets, datasets, curves). Vault rows carry
project_id (backfilled on project open for legacy databases).
Workflows carry project_id directly.
"""
from __future__ import annotations

import duckdb

from services.curve_family import resolve_family

from .models import OntologyObject
from .registry import OBJECT_TYPES

_SEARCHABLE = (
    "project",
    "well",
    "dataset",
    "curve",
    "formation_top",
    "zone_dataset",
    "vault_file",
    "workflow",
)


def _like(query: str) -> str:
    text = query.strip()
    return f"%{text}%" if text else "%"


def search(
    conn: duckdb.DuckDBPyConnection,
    project_id: str,
    object_type: str,
    query: str,
    limit: int = 20,
) -> list[OntologyObject]:
    """Case-insensitive label search inside the active project."""
    if object_type not in OBJECT_TYPES:
        known = ", ".join(sorted(OBJECT_TYPES))
        raise ValueError(f"Unknown object type. Choose one of: {known}.")
    if object_type not in _SEARCHABLE:
        raise ValueError(
            "Search supports wells, datasets, curves, tops, zones, files, workflows."
        )
    bounded = max(1, min(int(limit), 100))
    like = _like(query)
    if object_type == "well":
        return _search_wells(conn, project_id, like, bounded)
    if object_type == "curve":
        return _search_curves(conn, project_id, like, bounded)
    if object_type == "dataset":
        return _search_datasets(conn, project_id, like, bounded)
    if object_type == "formation_top":
        return _search_tops(conn, project_id, like, bounded)
    if object_type == "zone_dataset":
        return _search_zones(conn, project_id, like, bounded)
    if object_type == "vault_file":
        return _search_vault(conn, project_id, like, bounded)
    if object_type == "workflow":
        return _search_workflows(conn, project_id, like, bounded)
    return _search_project(conn, project_id, like)


def _search_wells(
    conn: duckdb.DuckDBPyConnection, project_id: str, like: str, limit: int
) -> list[OntologyObject]:
    rows = conn.execute(
        "SELECT well_id, well_name FROM wells WHERE project_id = ?"  # noqa: S608
        f" AND is_active = TRUE AND well_name ILIKE ? ORDER BY well_name LIMIT {limit}",
        [project_id, like],
    ).fetchall()
    return [
        {"object_type": "well", "object_id": r[0], "label": r[1], "interfaces": []}
        for r in rows
    ]


def _search_curves(
    conn: duckdb.DuckDBPyConnection, project_id: str, like: str, limit: int
) -> list[OntologyObject]:
    rows = conn.execute(
        "SELECT c.curve_id, c.curve_name, c.measurement FROM curves c"  # noqa: S608
        " JOIN wells w ON w.well_id = c.well_id"
        " WHERE w.project_id = ? AND c.is_active = TRUE"
        f" AND c.curve_name ILIKE ? ORDER BY c.curve_name LIMIT {limit}",
        [project_id, like],
    ).fetchall()
    out: list[OntologyObject] = []
    for row in rows:
        out.append(
            {
                "object_type": "curve",
                "object_id": row[0],
                "label": row[1],
                "measurement": row[2] or "",
                "family": resolve_family(conn, row[1]),
                "interfaces": ["DepthIndexed", "Measurable"],
            }
        )
    return out


def _search_datasets(
    conn: duckdb.DuckDBPyConnection, project_id: str, like: str, limit: int
) -> list[OntologyObject]:
    rows = conn.execute(
        "SELECT d.dataset_id, d.dataset_name, d.well_id FROM datasets d"  # noqa: S608
        " JOIN wells w ON w.well_id = d.well_id"
        " WHERE w.project_id = ? AND d.is_active = TRUE"
        f" AND d.dataset_name ILIKE ? ORDER BY d.dataset_name LIMIT {limit}",
        [project_id, like],
    ).fetchall()
    return [
        {
            "object_type": "dataset",
            "object_id": r[0],
            "label": r[1],
            "well_id": r[2],
            "interfaces": [],
        }
        for r in rows
    ]


def _search_tops(
    conn: duckdb.DuckDBPyConnection, project_id: str, like: str, limit: int
) -> list[OntologyObject]:
    rows = conn.execute(
        "SELECT t.top_id, t.formation_name, t.well_id FROM formation_tops t"  # noqa: S608
        " JOIN wells w ON w.well_id = t.well_id"
        " WHERE w.project_id = ? AND t.is_active = TRUE"
        f" AND t.formation_name ILIKE ? ORDER BY t.formation_name LIMIT {limit}",
        [project_id, like],
    ).fetchall()
    return [
        {
            "object_type": "formation_top",
            "object_id": r[0],
            "label": r[1],
            "well_id": r[2],
            "interfaces": ["Interpretable"],
        }
        for r in rows
    ]


def _search_zones(
    conn: duckdb.DuckDBPyConnection, project_id: str, like: str, limit: int
) -> list[OntologyObject]:
    rows = conn.execute(
        "SELECT z.id, z.name, z.well_id FROM zone_datasets z"  # noqa: S608
        " JOIN wells w ON w.well_id = z.well_id"
        f" WHERE w.project_id = ? AND z.name ILIKE ? ORDER BY z.name LIMIT {limit}",
        [project_id, like],
    ).fetchall()
    return [
        {
            "object_type": "zone_dataset",
            "object_id": r[0],
            "label": r[1],
            "well_id": r[2],
            "interfaces": ["Interpretable"],
        }
        for r in rows
    ]


def _search_vault(
    conn: duckdb.DuckDBPyConnection, project_id: str, like: str, limit: int
) -> list[OntologyObject]:
    rows = conn.execute(
        "SELECT file_id, file_name, well_id FROM vault_files"  # noqa: S608
        f" WHERE project_id = ? AND file_name ILIKE ? ORDER BY file_name LIMIT {limit}",
        [project_id, like],
    ).fetchall()
    out: list[OntologyObject] = []
    for row in rows:
        found: OntologyObject = {
            "object_type": "vault_file",
            "object_id": row[0],
            "label": row[1],
            "interfaces": [],
        }
        if row[2] is not None:
            found["well_id"] = str(row[2])
        out.append(found)
    return out


def _search_workflows(
    conn: duckdb.DuckDBPyConnection, project_id: str, like: str, limit: int
) -> list[OntologyObject]:
    rows = conn.execute(
        "SELECT workflow_id, workflow_name FROM workflows"  # noqa: S608
        f" WHERE project_id = ? AND workflow_name ILIKE ? ORDER BY workflow_name LIMIT {limit}",
        [project_id, like],
    ).fetchall()
    return [
        {"object_type": "workflow", "object_id": r[0], "label": r[1], "interfaces": []}
        for r in rows
    ]


def _search_project(
    conn: duckdb.DuckDBPyConnection, project_id: str, like: str
) -> list[OntologyObject]:
    row = conn.execute(
        "SELECT project_id, project_name FROM projects"
        " WHERE project_id = ? AND project_name ILIKE ?",
        [project_id, like],
    ).fetchone()
    if not row:
        return []
    return [{"object_type": "project", "object_id": row[0], "label": row[1], "interfaces": []}]
