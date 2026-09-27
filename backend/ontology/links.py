"""Ontology link queries. Active rows only, project-scoped."""
from __future__ import annotations

import duckdb

from database.project_entities.curve_lineage import descendant_curve_ids

from .models import OntologyLink


def well_datasets(
    conn: duckdb.DuckDBPyConnection, project_id: str, well_id: str
) -> list[OntologyLink]:
    """List well-has-dataset links for one well."""
    rows = conn.execute(
        """
        SELECT d.dataset_id FROM datasets d
        JOIN wells w ON w.well_id = d.well_id
        WHERE d.well_id = ? AND w.project_id = ?
          AND d.is_active = TRUE AND w.is_active = TRUE
        ORDER BY d.dataset_name
        """,
        [well_id, project_id],
    ).fetchall()
    return [
        {
            "link_type": "well-has-dataset",
            "from_type": "well",
            "from_id": well_id,
            "to_type": "dataset",
            "to_id": row[0],
        }
        for row in rows
    ]


def dataset_curves(
    conn: duckdb.DuckDBPyConnection, project_id: str, dataset_id: str
) -> list[OntologyLink]:
    """List dataset-has-curve links for one dataset."""
    rows = conn.execute(
        """
        SELECT c.curve_id FROM curves c
        JOIN datasets d ON d.dataset_id = c.dataset_id
        JOIN wells w ON w.well_id = d.well_id
        WHERE c.dataset_id = ? AND w.project_id = ?
          AND c.is_active = TRUE AND d.is_active = TRUE
        ORDER BY c.curve_name
        """,
        [dataset_id, project_id],
    ).fetchall()
    return [
        {
            "link_type": "dataset-has-curve",
            "from_type": "dataset",
            "from_id": dataset_id,
            "to_type": "curve",
            "to_id": row[0],
        }
        for row in rows
    ]


def curve_lineage(
    conn: duckdb.DuckDBPyConnection, curve_id: str
) -> list[OntologyLink]:
    """List curve-derived-from-curve links (parent + descendants)."""
    links: list[OntologyLink] = []
    parent = conn.execute(
        "SELECT parent_curve_id FROM curves WHERE curve_id = ?",
        [curve_id],
    ).fetchone()
    if parent and parent[0]:
        links.append(
            {
                "link_type": "curve-derived-from-curve",
                "from_type": "curve",
                "from_id": str(parent[0]),
                "to_type": "curve",
                "to_id": curve_id,
            }
        )
    for child_id in descendant_curve_ids(conn, curve_id):
        links.append(
            {
                "link_type": "curve-derived-from-curve",
                "from_type": "curve",
                "from_id": curve_id,
                "to_type": "curve",
                "to_id": child_id,
            }
        )
    return links


def well_tops(
    conn: duckdb.DuckDBPyConnection, project_id: str, well_id: str
) -> list[OntologyLink]:
    """List well-has-formation-top links for one well."""
    rows = conn.execute(
        """
        SELECT t.top_id FROM formation_tops t
        JOIN wells w ON w.well_id = t.well_id
        WHERE t.well_id = ? AND w.project_id = ? AND t.is_active = TRUE
        ORDER BY t.top_depth_md
        """,
        [well_id, project_id],
    ).fetchall()
    return [
        {
            "link_type": "well-has-formation-top",
            "from_type": "well",
            "from_id": well_id,
            "to_type": "formation_top",
            "to_id": row[0],
        }
        for row in rows
    ]


def well_zones(
    conn: duckdb.DuckDBPyConnection, project_id: str, well_id: str
) -> list[OntologyLink]:
    """List well-has-zone-dataset links for one well."""
    rows = conn.execute(
        """
        SELECT z.id FROM zone_datasets z
        JOIN wells w ON w.well_id = z.well_id
        WHERE z.well_id = ? AND w.project_id = ?
        ORDER BY z.name
        """,
        [well_id, project_id],
    ).fetchall()
    return [
        {
            "link_type": "well-has-zone-dataset",
            "from_type": "well",
            "from_id": well_id,
            "to_type": "zone_dataset",
            "to_id": row[0],
        }
        for row in rows
    ]
