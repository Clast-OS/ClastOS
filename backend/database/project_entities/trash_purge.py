"""Permanent purge of soft-deleted project items (Empty Trash).

Deletes every inactive well/dataset/curve plus their data rows. Two
physical realities shape this module. DuckDB parent-side FK checks ignore
same-transaction child deletes, so each dependency level commits
separately. And nested IN-subqueries over the lineage joins crash this
DuckDB version's planner (optional-pointer dereference, invalidating the
whole handle), so doomed id sets are materialized in Python and every
statement uses flat IN-lists. A doomed curve that still ancestors an
ACTIVE curve is retained with its data intact and reported, never
force-removed. Every stage is idempotent: re-running finishes a partial
purge. Vault file rows and files on disk are kept as the byte archive
(their well links are cleared for deleted wells only); audit_log is
append-only.
"""
from typing import Any, Dict

import duckdb


def _ids(conn: duckdb.DuckDBPyConnection, sql: str, params: list | None = None) -> set[str]:
    return {row[0] for row in conn.execute(sql, params or []).fetchall()}


def _in(ids: set[str]) -> str:
    return ", ".join("?" for _ in sorted(ids))


def _run_stage(conn: duckdb.DuckDBPyConnection, statements: list) -> None:
    conn.execute("BEGIN TRANSACTION")
    try:
        for statement in statements:
            if isinstance(statement, (list, tuple)):
                conn.execute(statement[0], statement[1])
            else:
                conn.execute(statement)
        conn.execute("COMMIT")
    except Exception:
        try:
            conn.execute("ROLLBACK")
        except Exception:
            pass
        raise


def _doomed_curve_ids(conn: duckdb.DuckDBPyConnection) -> set[str]:
    return _ids(conn, """
        SELECT c.curve_id FROM curves c
        LEFT JOIN datasets d ON d.dataset_id = c.dataset_id
        LEFT JOIN wells w ON w.well_id = c.well_id
        WHERE c.is_active = FALSE
           OR COALESCE(d.is_active, TRUE) = FALSE
           OR COALESCE(w.is_active, TRUE) = FALSE
    """)


def _doomed_dataset_ids(conn: duckdb.DuckDBPyConnection) -> set[str]:
    return _ids(conn, """
        SELECT d.dataset_id FROM datasets d
        LEFT JOIN wells w ON w.well_id = d.well_id
        WHERE d.is_active = FALSE OR COALESCE(w.is_active, TRUE) = FALSE
    """)


def _retained_curve_ids(conn: duckdb.DuckDBPyConnection, doomed: set[str]) -> set[str]:
    """Doomed curves that ancestor an active curve: kept with data intact."""
    parent_of = {
        row[0]: row[1]
        for row in conn.execute("SELECT curve_id, parent_curve_id FROM curves").fetchall()
        if row[1]
    }
    retained: set[str] = set()
    for curve_id in parent_of:
        if curve_id in doomed or curve_id in retained:
            continue
        ancestor = parent_of.get(curve_id)
        while ancestor is not None and ancestor in doomed and ancestor not in retained:
            retained.add(ancestor)
            ancestor = parent_of.get(ancestor)
    return retained


def _peel_layers(
    conn: duckdb.DuckDBPyConnection, purgeable: set[str]
) -> list[set[str]]:
    """Purgeable curves in children-before-parents layers."""
    parents: dict[str, set[str]] = {curve_id: set() for curve_id in purgeable}
    for row in conn.execute("SELECT curve_id, parent_curve_id FROM curves").fetchall():
        if row[0] in parents and row[1] in parents:
            parents[row[1]].add(row[0])
    layers: list[set[str]] = []
    pending = set(purgeable)
    while pending:
        leaves = {curve_id for curve_id in pending if not (parents[curve_id] & pending)}
        if not leaves:
            raise RuntimeError("Curve lineage cycle blocks trash purge.")
        layers.append(leaves)
        pending.difference_update(leaves)
    return layers


def purge_trash(conn: duckdb.DuckDBPyConnection) -> Dict[str, Any]:
    """Hard-delete trash contents. Returns purged/retained counts."""
    counts: Dict[str, Any] = {"wells": 0, "datasets": 0, "curves": 0, "data_rows": 0}
    doomed_curves = _doomed_curve_ids(conn)
    retained = _retained_curve_ids(conn, doomed_curves)
    purgeable_curves = doomed_curves - retained
    if purgeable_curves:
        params = sorted(purgeable_curves)
        for table in ("curve_data", "text_curve_data", "depth_gaps"):
            counts["data_rows"] += int(conn.execute(
                f"SELECT COUNT(*) FROM {table} WHERE curve_id IN ({_in(purgeable_curves)})",
                params,
            ).fetchone()[0] or 0)
        _run_stage(conn, [(
            f"DELETE FROM curve_data WHERE curve_id IN ({_in(purgeable_curves)})", params,
        ), (
            f"DELETE FROM text_curve_data WHERE curve_id IN ({_in(purgeable_curves)})", params,
        ), (
            f"DELETE FROM depth_gaps WHERE curve_id IN ({_in(purgeable_curves)})", params,
        )])
        for layer in _peel_layers(conn, purgeable_curves):
            _run_stage(conn, [(
                f"DELETE FROM curves WHERE curve_id IN ({_in(layer)})", sorted(layer),
            )])
            counts["curves"] += len(layer)
    purgeable_datasets = {
        dataset_id for dataset_id in _doomed_dataset_ids(conn)
        if not conn.execute(
            "SELECT 1 FROM curves WHERE dataset_id = ? LIMIT 1", [dataset_id]
        ).fetchone()
    }
    if purgeable_datasets:
        _run_stage(conn, [(
            f"DELETE FROM datasets WHERE dataset_id IN ({_in(purgeable_datasets)})",
            sorted(purgeable_datasets),
        )])
        counts["datasets"] = len(purgeable_datasets)
    purgeable_wells = {
        well_id
        for well_id in _ids(conn, "SELECT well_id FROM wells WHERE is_active = FALSE")
        if not conn.execute(
            "SELECT 1 FROM datasets WHERE well_id = ? LIMIT 1", [well_id]
        ).fetchone()
    }
    if purgeable_wells:
        purged_well_ids = sorted(purgeable_wells)
        zone_ids = _ids(conn, (
            f"SELECT id FROM zone_datasets WHERE well_id IN ({_in(purgeable_wells)})"
        ), purged_well_ids)
        statements: list = [(
            f"UPDATE vault_files SET well_id = NULL WHERE well_id IN ({_in(purgeable_wells)})",
            purged_well_ids,
        )]
        if zone_ids:
            statements.extend([(
                f"DELETE FROM zone_slots WHERE dataset_id IN ({_in(zone_ids)})", sorted(zone_ids),
            ), (
                f"DELETE FROM zone_edit_journal WHERE dataset_id IN ({_in(zone_ids)})", sorted(zone_ids),
            )])
        statements.append((
            f"DELETE FROM zone_datasets WHERE well_id IN ({_in(purgeable_wells)})",
            purged_well_ids,
        ))
        _run_stage(conn, statements)
        _run_stage(conn, [(
            f"DELETE FROM wells WHERE well_id IN ({_in(purgeable_wells)})",
            purged_well_ids,
        )])
        counts["wells"] = len(purgeable_wells)
    counts["retained"] = {
        "wells": len(_ids(conn, "SELECT well_id FROM wells WHERE is_active = FALSE")),
        "datasets": len(_ids(conn, "SELECT dataset_id FROM datasets WHERE is_active = FALSE")),
        "curves": len(_ids(conn, "SELECT curve_id FROM curves WHERE is_active = FALSE")),
    }
    try:
        conn.execute("CHECKPOINT")
    except Exception:
        pass
    return counts
