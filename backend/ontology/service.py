"""Ontology read facade over live DuckDB tables.

No schema changes. Every query is project-scoped and active-only.
Curves are enriched with the PWLS-first family so agent, workflows,
and UI share one measurement identity.
"""
from __future__ import annotations

import duckdb

from . import links, objects, search
from .models import OntologyLink, OntologyObject
from .registry import INTERFACES, LINK_TYPES, OBJECT_TYPES


def _require_type(object_type: str) -> None:
    if object_type not in OBJECT_TYPES:
        known = ", ".join(sorted(OBJECT_TYPES))
        raise ValueError(f"Unknown object type. Choose one of: {known}.")


def resolve_project_id(
    conn: duckdb.DuckDBPyConnection, project_id: str | None = None
) -> str:
    """Project id for conn-only callers (slash commands, scope helpers).

    Explicit id wins when it exists. Otherwise the active project wins when
    it exists in this database. Otherwise the sole project wins. Anything
    else is ambiguous, so it fails in plain English instead of leaking rows.
    """
    if project_id:
        found = conn.execute(
            "SELECT 1 FROM projects WHERE project_id = ?", [project_id]
        ).fetchone()
        if found:
            return str(project_id)
        raise ValueError("That project is not in the open database.")
    from database.connection_project import get_active_project

    active = get_active_project().get("project_id")
    if active and conn.execute(
        "SELECT 1 FROM projects WHERE project_id = ?", [active]
    ).fetchone():
        return str(active)
    rows = conn.execute("SELECT project_id FROM projects").fetchall()
    if len(rows) == 1:
        return str(rows[0][0])
    raise ValueError("No active project is open.")


def get_object(
    conn: duckdb.DuckDBPyConnection,
    project_id: str,
    object_type: str,
    object_id: str,
) -> OntologyObject | None:
    """Fetch one object by type + id inside the active project."""
    _require_type(object_type)
    if object_type == "well":
        return objects.get_well(conn, project_id, object_id)
    if object_type == "dataset":
        return objects.get_dataset(conn, project_id, object_id)
    if object_type == "curve":
        return objects.get_curve(conn, project_id, object_id)
    if object_type == "formation_top":
        return objects.get_top(conn, project_id, object_id)
    if object_type == "zone_dataset":
        return objects.get_zone_dataset(conn, project_id, object_id)
    if object_type == "vault_file":
        return objects.get_vault_file(conn, project_id, object_id)
    if object_type == "workflow":
        return objects.get_workflow(conn, project_id, object_id)
    if object_type == "project":
        return objects.get_project(conn, project_id, object_id)
    return None


def search_objects(
    conn: duckdb.DuckDBPyConnection,
    project_id: str,
    object_type: str,
    query: str,
    limit: int = 20,
) -> list[OntologyObject]:
    """Case-insensitive label search inside the active project."""
    _require_type(object_type)
    return search.search(conn, project_id, object_type, query, limit)


def list_links(
    conn: duckdb.DuckDBPyConnection,
    project_id: str,
    object_type: str,
    object_id: str,
) -> list[OntologyLink]:
    """List outbound links for one object."""
    _require_type(object_type)
    if object_type == "well":
        return [
            *links.well_datasets(conn, project_id, object_id),
            *links.well_tops(conn, project_id, object_id),
            *links.well_zones(conn, project_id, object_id),
        ]
    if object_type == "dataset":
        return links.dataset_curves(conn, project_id, dataset_id=object_id)
    if object_type == "curve":
        return links.curve_lineage(conn, curve_id=object_id)
    return []


def describe() -> dict[str, object]:
    """Return the static manifest for clients and the agent."""
    return {
        "object_types": [{"name": n, **s} for n, s in OBJECT_TYPES.items()],
        "link_types": LINK_TYPES,
        "interfaces": INTERFACES,
    }
