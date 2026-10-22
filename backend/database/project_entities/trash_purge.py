"""Permanent purge of soft-deleted project items (Empty Trash).

Deletes every inactive well/dataset/curve plus their data rows, and every
row that still foreign-keys into them: waveform channels, formation tops,
deviation surveys and their data points, workflow runs, RCA/SCAL staging
rows (with their extra-measurement sidecars), and zone datasets/slots/
journal rows. Two physical realities shape this module. DuckDB parent-side
FK checks ignore same-transaction child deletes, so each dependency level
commits separately. And nested IN-subqueries over the lineage joins crash
this DuckDB version's planner (optional-pointer dereference, invalidating
the whole handle), so doomed id sets are materialized in Python and every
statement uses flat IN-lists. Purging is permanent and detaches lineage
first: curves whose parent_curve_id points at a purged curve are re-linked
to NULL, exactly as hard_delete_curve does on delete. Workflow overwrites
and curve dedupe park replaced versions in trash as ancestors of active
versions (services/curve_dedupe.py expects Empty Trash to purge them), so
retaining ancestors would wedge the trash forever. DuckDB 1.4.4 rejects
UPDATE on an FK column of a row that still has child rows, so a
data-carrying curve cannot be re-linked in place: detach_lineage_link
shuttles its data rows through a throwaway twin row, and heal_purge_twins
(run on project open and before every purge) recovers dances a crash
interrupted. Every stage is idempotent: re-running finishes a partial
purge. Vault file rows
and files on disk are kept as the byte archive (their well links are
cleared for deleted wells only); audit_log is append-only. A dependent the
known cleanups do not cover surfaces as TrashPurgeBlockedError so the API
can answer in plain English instead of a raw 500.
"""
import uuid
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


class TrashPurgeBlockedError(RuntimeError):
    """A purge stage was blocked by rows still referencing a doomed parent."""


_PURGE_STAGE_LIFECYCLE = "purge-detach"


def _detachable_copy_columns(conn: duckdb.DuckDBPyConnection) -> list[str]:
    """Curves columns copied verbatim onto a shuttle twin."""
    rows = conn.execute(
        "SELECT column_name FROM information_schema.columns WHERE table_name = 'curves'"
    ).fetchall()
    excluded = {
        "curve_id", "parent_curve_id", "is_active",
        "lifecycle_stage", "processing_note",
    }
    return [row[0] for row in rows if row[0] not in excluded]


def _move_curve_data(
    conn: duckdb.DuckDBPyConnection, from_id: str, to_id: str
) -> None:
    """Re-point one curve's data rows at another curve id (own stage)."""
    _run_stage(conn, [(
        "UPDATE curve_data SET curve_id = ? WHERE curve_id = ?", [to_id, from_id],
    ), (
        "UPDATE text_curve_data SET curve_id = ? WHERE curve_id = ?", [to_id, from_id],
    ), (
        "UPDATE depth_gaps SET curve_id = ? WHERE curve_id = ?", [to_id, from_id],
    )])


def detach_lineage_link(conn: duckdb.DuckDBPyConnection, curve_id: str) -> None:
    """Clear one curve's parent_curve_id even when the curve carries data.

    DuckDB 1.4.4 rejects UPDATE on an FK column of a row that still has
    child rows, so a data-carrying curve cannot be re-linked in place.
    Its data rows shuttle to a throwaway inactive twin (lifecycle_stage
    'purge-detach', processing_note names the owner), the now-childless
    curve is detached, the data returns, and the twin is deleted. Each
    step commits separately; heal_purge_twins recovers any dance a crash
    interrupted.
    """
    twin_id = str(uuid.uuid4())
    copy_cols = ", ".join(_detachable_copy_columns(conn))
    _run_stage(conn, [(
        f"INSERT INTO curves (curve_id, {copy_cols}, parent_curve_id, is_active,"
        f" lifecycle_stage, processing_note)"
        f" SELECT ?, {copy_cols}, NULL, FALSE, ?, ? FROM curves WHERE curve_id = ?",
        [twin_id, _PURGE_STAGE_LIFECYCLE, f"{_PURGE_STAGE_LIFECYCLE}:{curve_id}", curve_id],
    )])
    _move_curve_data(conn, curve_id, twin_id)
    _run_stage(conn, [(
        "UPDATE curves SET parent_curve_id = NULL WHERE curve_id = ?", [curve_id],
    )])
    _move_curve_data(conn, twin_id, curve_id)
    _run_stage(conn, [(
        "DELETE FROM curves WHERE curve_id = ?", [twin_id],
    )])


def heal_purge_twins(conn: duckdb.DuckDBPyConnection) -> None:
    """Finish data-shuttle dances a crash interrupted.

    A twin row (lifecycle_stage 'purge-detach') holds a curve's data rows
    between shuttle steps; its processing_note names the owner as
    'purge-detach:<curve_id>'. Return any stranded rows, then drop the
    twin. A data-carrying twin whose owner row is gone keeps both, so no
    purge path can strand user data. Idempotent: safe on every open.
    """
    twins = conn.execute(
        "SELECT curve_id, processing_note FROM curves WHERE lifecycle_stage = ?",
        [_PURGE_STAGE_LIFECYCLE],
    ).fetchall()
    for twin_id, note in twins:
        owner = note.split(":", 1)[1] if note and ":" in note else None
        stranded = conn.execute(
            "SELECT 1 FROM curve_data WHERE curve_id = ?"
            " UNION ALL SELECT 1 FROM text_curve_data WHERE curve_id = ?"
            " UNION ALL SELECT 1 FROM depth_gaps WHERE curve_id = ? LIMIT 1",
            [twin_id, twin_id, twin_id],
        ).fetchone()
        if stranded:
            if not owner or not conn.execute(
                "SELECT 1 FROM curves WHERE curve_id = ?", [owner]
            ).fetchone():
                continue
            _move_curve_data(conn, twin_id, owner)
        _run_stage(conn, [(
            "DELETE FROM curves WHERE curve_id = ?", [twin_id],
        )])


def _detach_survivors(
    conn: duckdb.DuckDBPyConnection, purgeable: set[str]
) -> None:
    """Detach active curves whose parent is being purged."""
    survivors = _ids(conn, (
        f"SELECT curve_id FROM curves WHERE parent_curve_id IN ({_in(purgeable)})"
        " AND is_active = TRUE"
    ), sorted(purgeable))
    for curve_id in sorted(survivors):
        detach_lineage_link(conn, curve_id)


def _purge_dataset_dependents(
    conn: duckdb.DuckDBPyConnection, dataset_ids: set[str]
) -> None:
    """Delete rows that foreign-key into the doomed datasets.

    Waveform channels and RCA/SCAL staging rows hang off datasets; the RCA
    sidecars (rca_extra_measurements) hang off rca_basic_properties.
    Children commit before parents: DuckDB's parent-side FK check ignores
    same-transaction child deletes, so each level needs its own committed
    stage before the caller can remove the datasets themselves.
    """
    ids = sorted(dataset_ids)
    doomed_rca = _ids(conn, (
        f"SELECT id FROM rca_basic_properties WHERE dataset_id IN ({_in(ids)})"
    ), ids)
    leaves: list = [
        (f"DELETE FROM waveform_channels WHERE dataset_id IN ({_in(ids)})", ids),
        (f"DELETE FROM scal_relative_permeability WHERE dataset_id IN ({_in(ids)})", ids),
        (f"DELETE FROM scal_curve_data WHERE dataset_id IN ({_in(ids)})", ids),
        (f"DELETE FROM scal_extra_measurements WHERE dataset_id IN ({_in(ids)})", ids),
    ]
    if doomed_rca:
        leaves.append((
            f"DELETE FROM rca_extra_measurements WHERE basic_row_id IN ({_in(doomed_rca)})",
            sorted(doomed_rca),
        ))
    _run_stage(conn, leaves)
    if doomed_rca:
        _run_stage(conn, [(
            f"DELETE FROM rca_basic_properties WHERE id IN ({_in(doomed_rca)})",
            sorted(doomed_rca),
        )])


def _purge_well_dependents(
    conn: duckdb.DuckDBPyConnection, well_ids: set[str]
) -> None:
    """Delete rows that foreign-key into the doomed wells.

    Formation tops, deviation surveys with their data points, workflow
    runs, and waveform channels referencing the well are removed. RCA/SCAL
    rows whose dataset lives under a surviving well are cleared by their
    well link — a row declaring a purged well is well-scoped data and dies
    with it. Vault files survive as the byte archive with the well link
    cleared. Zone datasets have no FK constraints, but their slots and
    journal rows are still removed with them. Children commit before
    parents, as everywhere in this module.
    """
    ids = sorted(well_ids)
    doomed_surveys = _ids(conn, (
        f"SELECT survey_id FROM deviation_surveys WHERE well_id IN ({_in(ids)})"
    ), ids)
    doomed_rca = _ids(conn, (
        f"SELECT id FROM rca_basic_properties WHERE well_id IN ({_in(ids)})"
    ), ids)
    zone_ids = _ids(conn, (
        f"SELECT id FROM zone_datasets WHERE well_id IN ({_in(ids)})"
    ), ids)
    leaves: list = [
        (f"UPDATE vault_files SET well_id = NULL WHERE well_id IN ({_in(ids)})", ids),
        (f"DELETE FROM formation_tops WHERE well_id IN ({_in(ids)})", ids),
        (f"DELETE FROM workflow_runs WHERE well_id IN ({_in(ids)})", ids),
        (f"DELETE FROM waveform_channels WHERE well_id IN ({_in(ids)})", ids),
        (f"DELETE FROM scal_relative_permeability WHERE well_id IN ({_in(ids)})", ids),
        (f"DELETE FROM scal_curve_data WHERE well_id IN ({_in(ids)})", ids),
        (f"DELETE FROM scal_extra_measurements WHERE well_id IN ({_in(ids)})", ids),
    ]
    if doomed_surveys:
        leaves.append((
            f"DELETE FROM deviation_survey_data WHERE survey_id IN ({_in(doomed_surveys)})",
            sorted(doomed_surveys),
        ))
    if doomed_rca:
        leaves.append((
            f"DELETE FROM rca_extra_measurements WHERE basic_row_id IN ({_in(doomed_rca)})",
            sorted(doomed_rca),
        ))
    if zone_ids:
        leaves.extend([
            (f"DELETE FROM zone_slots WHERE dataset_id IN ({_in(zone_ids)})", sorted(zone_ids)),
            (f"DELETE FROM zone_edit_journal WHERE dataset_id IN ({_in(zone_ids)})", sorted(zone_ids)),
        ])
    _run_stage(conn, leaves)
    parents: list = []
    if doomed_surveys:
        parents.append((
            f"DELETE FROM deviation_surveys WHERE survey_id IN ({_in(doomed_surveys)})",
            sorted(doomed_surveys),
        ))
    if doomed_rca:
        parents.append((
            f"DELETE FROM rca_basic_properties WHERE id IN ({_in(doomed_rca)})",
            sorted(doomed_rca),
        ))
    if zone_ids:
        parents.append((
            f"DELETE FROM zone_datasets WHERE id IN ({_in(zone_ids)})",
            sorted(zone_ids),
        ))
    if parents:
        _run_stage(conn, parents)


def purge_trash(conn: duckdb.DuckDBPyConnection) -> Dict[str, Any]:
    """Hard-delete trash contents. Returns purged/retained counts.

    A reference the known dependent cleanups do not cover surfaces as
    TrashPurgeBlockedError so the API can answer in plain English.
    """
    try:
        heal_purge_twins(conn)
        return _purge_stages(conn)
    except duckdb.ConstraintException as exc:
        raise TrashPurgeBlockedError(
            "Empty Trash could not finish: some trashed items are still"
            " referenced by other project data. Restore those items or"
            " remove the data referencing them, then try again."
        ) from exc


def _purge_stages(conn: duckdb.DuckDBPyConnection) -> Dict[str, Any]:
    counts: Dict[str, Any] = {"wells": 0, "datasets": 0, "curves": 0, "data_rows": 0}
    purgeable_curves = _doomed_curve_ids(conn)
    if purgeable_curves:
        params = sorted(purgeable_curves)
        for table in ("curve_data", "text_curve_data", "depth_gaps"):
            counts["data_rows"] += int(conn.execute(
                f"SELECT COUNT(*) FROM {table} WHERE curve_id IN ({_in(purgeable_curves)})",
                params,
            ).fetchone()[0] or 0)
        # Detach active descendants of purged curves before the deletes: an
        # active curve must never point at a purged parent. Doomed-to-doomed
        # links stay intact, so _peel_layers below still orders children
        # before parents.
        _detach_survivors(conn, purgeable_curves)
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
        _purge_dataset_dependents(conn, purgeable_datasets)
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
        _purge_well_dependents(conn, purgeable_wells)
        _run_stage(conn, [(
            f"DELETE FROM wells WHERE well_id IN ({_in(purgeable_wells)})",
            sorted(purgeable_wells),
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
