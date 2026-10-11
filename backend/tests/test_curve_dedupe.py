from __future__ import annotations

import uuid

from database.connection import get_db
from services.curve_dedupe import dedupe_duplicate_curves
from tests.workflow_fixtures import workflow_client  # noqa: F401


def _well_id() -> str:
    return get_db.get_connection().execute(
        "SELECT well_id FROM wells WHERE is_active = TRUE LIMIT 1"
    ).fetchone()[0]


def _add_curve(well_id: str, name: str, version: int | None = None) -> str:
    conn = get_db.get_connection()
    dataset_id, loaded_by = conn.execute(
        "SELECT dataset_id, loaded_by FROM datasets WHERE well_id = ? LIMIT 1", [well_id]
    ).fetchone()
    curve_id = str(uuid.uuid4())
    conn.execute(
        "INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_name_original, "
        "curve_type, unit, depth_from, depth_to, point_count, measurement, version_number, loaded_by) "
        "VALUES (?, ?, ?, ?, ?, 'raw', 'g/cc', 1000, 1002, 5, 'bulk_density', ?, ?)",
        [curve_id, dataset_id, well_id, name, name, version, loaded_by],
    )
    return curve_id


def test_dedupe_keeps_latest_and_trashes_older(workflow_client):
    well_id = _well_id()
    old_id = _add_curve(well_id, "RHOX", version=1)
    new_id = _add_curve(well_id, "RHOX", version=2)

    result = dedupe_duplicate_curves(get_db.get_connection(), well_id)

    assert result == {"trashed": 1, "groups": 1}
    conn = get_db.get_connection()
    assert conn.execute("SELECT is_active FROM curves WHERE curve_id = ?", [new_id]).fetchone()[0] is True
    assert conn.execute("SELECT is_active FROM curves WHERE curve_id = ?", [old_id]).fetchone()[0] is False


def test_dedupe_is_case_insensitive_and_per_well(workflow_client):
    conn = get_db.get_connection()
    well_id = _well_id()
    other_well = conn.execute(
        "SELECT well_id FROM wells WHERE is_active = TRUE AND well_id != ? LIMIT 1", [well_id]
    ).fetchone()
    dup_id = _add_curve(well_id, "rhox", version=1)
    _add_curve(well_id, "RHOX", version=2)
    other_id = _add_curve(other_well[0], "RHOX", version=1)
    keep_id = _add_curve(well_id, "NPHX", version=1)

    result = dedupe_duplicate_curves(get_db.get_connection())

    assert result["trashed"] == 1
    assert conn.execute("SELECT is_active FROM curves WHERE curve_id = ?", [dup_id]).fetchone()[0] is False
    assert conn.execute("SELECT is_active FROM curves WHERE curve_id = ?", [other_id]).fetchone()[0] is True
    assert conn.execute("SELECT is_active FROM curves WHERE curve_id = ?", [keep_id]).fetchone()[0] is True


def test_dedupe_no_duplicates_no_changes(workflow_client):
    assert dedupe_duplicate_curves(get_db.get_connection()) == {"trashed": 0, "groups": 0}


def test_dedupe_preserves_same_mnemonic_across_datasets(workflow_client):
    """Same mnemonic in different datasets is legitimate (re-imports land in
    a new dataset per commit) and must stay active for the ambiguity UX."""
    conn = get_db.get_connection()
    well_id = _well_id()
    dataset_ids = [
        row[0]
        for row in conn.execute(
            "SELECT dataset_id FROM datasets WHERE well_id = ? ORDER BY dataset_id LIMIT 2",
            [well_id],
        ).fetchall()
    ]
    if len(dataset_ids) < 2:
        dataset_ids.append(_second_dataset(conn, well_id))
    first_id = _add_curve_in_dataset(conn, well_id, dataset_ids[0], "RHOB")
    second_id = _add_curve_in_dataset(conn, well_id, dataset_ids[1], "RHOB")

    result = dedupe_duplicate_curves(conn, well_id)

    assert result == {"trashed": 0, "groups": 0}
    assert conn.execute("SELECT is_active FROM curves WHERE curve_id = ?", [first_id]).fetchone()[0] is True
    assert conn.execute("SELECT is_active FROM curves WHERE curve_id = ?", [second_id]).fetchone()[0] is True


def _second_dataset(conn, well_id: str) -> str:
    dataset_id = str(uuid.uuid4())
    loaded_by = conn.execute(
        "SELECT loaded_by FROM datasets WHERE well_id = ? LIMIT 1", [well_id]
    ).fetchone()[0]
    conn.execute(
        "INSERT INTO datasets (dataset_id, well_id, dataset_name, dataset_type, "
        "depth_from, depth_to, depth_type, loaded_by) "
        "VALUES (?, ?, 'Second Run', 'raw', 1000, 1002, 'MD', ?)",
        [dataset_id, well_id, loaded_by],
    )
    return dataset_id


def _add_curve_in_dataset(conn, well_id: str, dataset_id: str, name: str) -> str:
    loaded_by = conn.execute(
        "SELECT loaded_by FROM datasets WHERE dataset_id = ?", [dataset_id]
    ).fetchone()[0]
    curve_id = str(uuid.uuid4())
    conn.execute(
        "INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_name_original, "
        "curve_type, unit, depth_from, depth_to, point_count, measurement, loaded_by) "
        "VALUES (?, ?, ?, ?, ?, 'raw', 'g/cc', 1000, 1002, 5, 'bulk_density', ?)",
        [curve_id, dataset_id, well_id, name, name, loaded_by],
    )
    return curve_id
