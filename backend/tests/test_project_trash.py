"""Regression tests for project trash."""
import uuid

import pytest

from database.connection import get_db
from database.project_entities import (
    TrashPurgeBlockedError,
    hard_delete_curve,
    hard_delete_dataset,
    list_trash_items,
    purge_trash,
    restore_trash_item,
    soft_delete_well,
)
from database.tables import create_vault_files_table
from services.migration import run_migration
from tests.test_project_entity_deletes import _seed_graph


def test_dataset_delete_moves_top_level_dataset_to_trash():
    conn, dataset_id, parent_id, _ = _seed_graph()
    try:
        hard_delete_dataset(conn, dataset_id)
        items = list_trash_items(conn)
        assert items == [{
            "id": dataset_id,
            "type": "dataset",
            "name": "d1",
            "parent": "w",
            "child_count": 1,
        }]
        restore_trash_item(conn, "dataset", dataset_id)
        assert conn.execute("SELECT is_active FROM curves WHERE curve_id = ?", [parent_id]).fetchone() == (True,)
    finally:
        get_db.close()


def test_empty_trash_purges_inactive_tree_and_detaches_active():
    conn, ds1, parent_id, child_id = _seed_graph()
    try:
        user_id = conn.execute("SELECT user_id FROM users LIMIT 1").fetchone()[0]
        well_id = conn.execute("SELECT well_id FROM wells WHERE well_name = 'w'").fetchone()[0]
        proj_id = conn.execute("SELECT project_id FROM projects LIMIT 1").fetchone()[0]
        # Second, fully active well that the purge must spare.
        conn.execute(
            "INSERT INTO wells (well_id, project_id, well_name, loaded_by)"
            " VALUES ('w2', ?, 'w2', ?)",
            [proj_id, user_id],
        )
        conn.execute(
            "INSERT INTO datasets (dataset_id, well_id, dataset_name, dataset_type,"
            " depth_type, loaded_by) VALUES ('d3', 'w2', 'd3', 'raw', 'MD', ?)",
            [user_id],
        )
        conn.execute(
            "INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_type,"
            " unit, depth_from, depth_to, point_count, loaded_by)"
            " VALUES ('c3', 'd3', 'w2', 'KEPT', 'raw', 'gAPI', 0, 100, 1, ?)",
            [user_id],
        )
        # Active curve parented by a doomed curve: the purge detaches the
        # link (hard_delete_curve's precedent) instead of retaining forever.
        conn.execute(
            "INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_type,"
            " unit, depth_from, depth_to, point_count, loaded_by, parent_curve_id)"
            " VALUES ('c4', 'd3', 'w2', 'LIVE-CHILD', 'raw', 'gAPI', 0, 100, 1, ?, ?)",
            [user_id, parent_id],
        )
        conn.execute(
            "INSERT INTO curve_data (curve_id, depth, depth_original, value,"
            " value_original, unit_original, quality_flag)"
            " VALUES (?, 0, 0, 1, 1, 'gAPI', 0), (?, 1, 1, 2, 2, 'gAPI', 0)",
            [parent_id, child_id],
        )
        conn.execute(
            "INSERT INTO vault_files (file_id, file_name, file_path, file_type,"
            " file_size_bytes, checksum_sha256, loaded_by, well_id)"
            " VALUES (?, 'w.las', 'vault/w.las', 'las', 10, 'abc', ?, ?)",
            [str(uuid.uuid4()), user_id, well_id],
        )
        audit_before = conn.execute("SELECT COUNT(*) FROM audit_log").fetchone()[0]
        soft_delete_well(conn, well_id)

        purged = purge_trash(conn)

        assert purged["wells"] == 1
        assert purged["datasets"] == 2
        assert purged["curves"] == 2
        assert purged["data_rows"] == 3  # two curve_data rows plus the seeded depth gap
        assert purged["retained"] == {"wells": 0, "datasets": 0, "curves": 0}
        assert sorted(r[0] for r in conn.execute("SELECT well_name FROM wells").fetchall()) == ["w2"]
        assert sorted(r[0] for r in conn.execute("SELECT curve_name FROM curves").fetchall()) == ["KEPT", "LIVE-CHILD"]
        # The active descendant survives with its lineage link detached.
        assert conn.execute(
            "SELECT parent_curve_id FROM curves WHERE curve_name = 'LIVE-CHILD'"
        ).fetchone() == (None,)
        assert conn.execute("SELECT COUNT(*) FROM curve_data").fetchone()[0] == 0
        assert list_trash_items(conn) == []
        again = purge_trash(conn)
        assert again["wells"] == 0 and again["curves"] == 0 and again["data_rows"] == 0
        # Archive kept; the purged well's vault link is cleared.
        vault = conn.execute("SELECT well_id FROM vault_files WHERE file_name = 'w.las'").fetchone()
        assert vault == (None,)
        assert conn.execute("SELECT COUNT(*) FROM audit_log").fetchone()[0] == audit_before
    finally:
        get_db.close()


def test_empty_trash_purges_unreferenced_tree_fully():
    conn, ds1, parent_id, child_id = _seed_graph()
    try:
        user_id = conn.execute("SELECT user_id FROM users LIMIT 1").fetchone()[0]
        conn.execute(
            "INSERT INTO curve_data (curve_id, depth, depth_original, value,"
            " value_original, unit_original, quality_flag)"
            " VALUES (?, 0, 0, 1, 1, 'gAPI', 0), (?, 1, 1, 2, 2, 'gAPI', 0)",
            [parent_id, child_id],
        )
        well_id = conn.execute("SELECT well_id FROM wells LIMIT 1").fetchone()[0]
        conn.execute(
            "INSERT INTO vault_files (file_id, file_name, file_path, file_type,"
            " file_size_bytes, checksum_sha256, loaded_by, well_id)"
            " VALUES (?, 'gone.las', 'vault/gone.las', 'las', 10, 'def', ?, ?)",
            [str(uuid.uuid4()), user_id, well_id],
        )
        soft_delete_well(conn, well_id)

        purged = purge_trash(conn)

        assert purged["wells"] == 1
        assert purged["datasets"] == 2
        assert purged["curves"] == 2
        assert purged["data_rows"] == 3
        assert purged["retained"] == {"wells": 0, "datasets": 0, "curves": 0}
        assert conn.execute("SELECT COUNT(*) FROM wells").fetchone()[0] == 0
        assert conn.execute("SELECT COUNT(*) FROM curve_data").fetchone()[0] == 0
        assert conn.execute("SELECT COUNT(*) FROM depth_gaps").fetchone()[0] == 0
        assert list_trash_items(conn) == []
        # Deleted well's vault link cleared, archive row kept.
        vault = conn.execute("SELECT well_id FROM vault_files WHERE file_name = 'gone.las'").fetchone()
        assert vault == (None,)
    finally:
        get_db.close()


def test_curve_delete_moves_curve_to_trash_and_restores_parent():
    conn, _, parent_id, _ = _seed_graph()
    try:
        hard_delete_curve(conn, parent_id)
        items = list_trash_items(conn)
        assert items[0]["type"] == "curve"
        assert items[0]["name"] == "PARENT"
        assert items[0]["parent"] == "w / d1"
        restore_trash_item(conn, "curve", parent_id)
        row = conn.execute("SELECT is_active FROM curves WHERE curve_id = ?", [parent_id]).fetchone()
        assert row == (True,)
    finally:
        get_db.close()


def test_empty_trash_survives_legacy_vault_files_without_project_fk():
    """Purge must survive the legacy vault_files shape.

    Legacy project files carry vault_files.project_id without its foreign
    key (the column arrived via ALTER). Table initialization has to skip
    CREATE when the table exists: DuckDB 1.4.4 binds the DDL's declared FKs
    even under CREATE TABLE IF NOT EXISTS, and the phantom project_id FK
    made purge_trash's final DELETE FROM wells die with an internal
    optional-pointer assertion, wedging the connection (Empty Trash 500).
    """
    conn, _, _, _ = _seed_graph()
    try:
        user_id = conn.execute("SELECT user_id FROM users LIMIT 1").fetchone()[0]
        well_id = conn.execute("SELECT well_id FROM wells LIMIT 1").fetchone()[0]
        # Rebuild vault_files in its legacy shape: project_id, no FK on it.
        conn.execute("DROP TABLE vault_files")
        conn.execute("""
            CREATE TABLE vault_files (
                file_id TEXT PRIMARY KEY,
                well_id TEXT REFERENCES wells(well_id),
                file_name TEXT NOT NULL,
                file_path TEXT NOT NULL,
                file_type TEXT NOT NULL,
                file_size_bytes INTEGER NOT NULL,
                checksum_sha256 TEXT NOT NULL,
                date_loaded TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                loaded_by TEXT NOT NULL REFERENCES users(user_id),
                source_system TEXT,
                is_verified BOOLEAN NOT NULL DEFAULT FALSE,
                last_verified TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                notes TEXT,
                project_id TEXT
            )
        """)
        conn.execute(
            "INSERT INTO vault_files (file_id, file_name, file_path, file_type,"
            " file_size_bytes, checksum_sha256, loaded_by, well_id)"
            " VALUES (?, 'gone.las', 'vault/gone.las', 'las', 10, 'def', ?, ?)",
            [str(uuid.uuid4()), user_id, well_id],
        )
        # A project open re-runs table creation: it must not rebind the FK.
        create_vault_files_table(conn)
        soft_delete_well(conn, well_id)

        purged = purge_trash(conn)

        assert purged["wells"] == 1
        assert conn.execute("SELECT COUNT(*) FROM wells").fetchone()[0] == 0
        vault = conn.execute("SELECT well_id FROM vault_files WHERE file_name = 'gone.las'").fetchone()
        assert vault == (None,)
    finally:
        get_db.close()


def _seed_dependents(conn, well_id: str, dataset_id: str, user_id: str) -> None:
    """Seed one row in every table that foreign-keys into wells/datasets."""
    project_id = conn.execute("SELECT project_id FROM projects LIMIT 1").fetchone()[0]
    conn.execute(
        "INSERT INTO formation_tops (top_id, well_id, formation_name, top_depth_md,"
        " interpreter, interpretation_date) VALUES (?, ?, 'Top A', 1000.0, ?, CURRENT_DATE)",
        [str(uuid.uuid4()), well_id, user_id],
    )
    survey_id = str(uuid.uuid4())
    conn.execute(
        "INSERT INTO deviation_surveys (survey_id, well_id, survey_name, survey_type)"
        " VALUES (?, ?, 's1', 'directional')",
        [survey_id, well_id],
    )
    conn.execute(
        "INSERT INTO deviation_survey_data (survey_id, md, md_original, inclination,"
        " azimuth, tvd, tvd_original, northing, easting, unit_original)"
        " VALUES (?, 0, 0, 0, 0, 0, 0, 0, 0, 'm')",
        [survey_id],
    )
    workflow_id = str(uuid.uuid4())
    conn.execute(
        "INSERT INTO workflows (workflow_id, project_id, workflow_name, definition,"
        " created_by) VALUES (?, ?, 'wf', '{}', ?)",
        [workflow_id, project_id, user_id],
    )
    conn.execute(
        "INSERT INTO workflow_runs (run_id, workflow_id, well_id, run_by, status,"
        " parameters_used) VALUES (?, ?, ?, ?, 'completed', '{}')",
        [str(uuid.uuid4()), workflow_id, well_id, user_id],
    )
    conn.execute(
        "INSERT INTO waveform_channels (waveform_id, dataset_id, well_id,"
        " channel_name, channel_name_original, shape, value_dtype, n_levels,"
        " values, depths, depths_original, loaded_by)"
        " VALUES (?, ?, ?, 'WFA', 'WFA', '[2]', 'int16', 1, ?, ?, ?, ?)",
        [str(uuid.uuid4()), dataset_id, well_id, b"\x00\x01", b"\x00" * 8, b"\x00" * 8, user_id],
    )
    rca_id = str(uuid.uuid4())
    conn.execute(
        "INSERT INTO rca_basic_properties (id, dataset_id, well_id) VALUES (?, ?, ?)",
        [rca_id, dataset_id, well_id],
    )
    conn.execute(
        "INSERT INTO rca_extra_measurements (id, basic_row_id, measurement)"
        " VALUES (?, ?, 'grain_density')",
        [str(uuid.uuid4()), rca_id],
    )
    for table in ("scal_relative_permeability", "scal_curve_data"):
        conn.execute(
            f"INSERT INTO {table} (id, dataset_id, well_id) VALUES (?, ?, ?)",
            [str(uuid.uuid4()), dataset_id, well_id],
        )
    conn.execute(
        "INSERT INTO scal_extra_measurements (id, dataset_id, well_id, measurement)"
        " VALUES (?, ?, ?, 'co2_kr')",
        [str(uuid.uuid4()), dataset_id, well_id],
    )
    zone_id = str(uuid.uuid4())
    conn.execute(
        "INSERT INTO zone_datasets (id, well_id, name, envelope_top_md, envelope_base_md,"
        " created_at, updated_at) VALUES (?, ?, 'zones', 0, 100, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)",
        [zone_id, well_id],
    )
    conn.execute(
        "INSERT INTO zone_slots (id, dataset_id, ord, top_md, base_md, zone_name,"
        " created_at, updated_at) VALUES (?, ?, 0, 0, 50, 'Zone 1', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)",
        [str(uuid.uuid4()), zone_id],
    )
    conn.execute(
        "INSERT INTO zone_edit_journal (id, dataset_id, seq, op, before_json, after_json,"
        " created_at) VALUES (?, ?, 0, 'create', '{}', '{}', CURRENT_TIMESTAMP)",
        [str(uuid.uuid4()), zone_id],
    )
    conn.execute(
        "INSERT INTO vault_files (file_id, file_name, file_path, file_type,"
        " file_size_bytes, checksum_sha256, loaded_by, well_id)"
        " VALUES (?, 'w.las', 'vault/w.las', 'las', 10, 'abc', ?, ?)",
        [str(uuid.uuid4()), user_id, well_id],
    )


def test_empty_trash_purges_well_dependents():
    """A trashed well with tops/surveys/runs/waveforms/zones must fully purge.

    Regression: the well stage only pre-cleaned vault_files and zone rows,
    so DuckDB's parent-side FK check made DELETE FROM wells fail on any
    surviving formation_tops / deviation_surveys / workflow_runs /
    waveform_channels / RCA-SCAL row, wedging Empty Trash on a 500.
    """
    conn, ds1, parent_id, child_id = _seed_graph()
    try:
        user_id = conn.execute("SELECT user_id FROM users LIMIT 1").fetchone()[0]
        well_id = conn.execute("SELECT well_id FROM wells LIMIT 1").fetchone()[0]
        _seed_dependents(conn, well_id, ds1, user_id)
        soft_delete_well(conn, well_id)

        purged = purge_trash(conn)

        assert purged["wells"] == 1
        assert purged["datasets"] == 2
        assert purged["curves"] == 2
        assert purged["retained"] == {"wells": 0, "datasets": 0, "curves": 0}
        assert list_trash_items(conn) == []
        for table in (
            "formation_tops", "deviation_surveys", "deviation_survey_data",
            "workflow_runs", "waveform_channels", "rca_basic_properties",
            "rca_extra_measurements", "scal_relative_permeability",
            "scal_curve_data", "scal_extra_measurements",
            "zone_datasets", "zone_slots", "zone_edit_journal",
        ):
            assert conn.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0] == 0, table
        # Project-level workflow definitions and the vault archive survive.
        assert conn.execute("SELECT COUNT(*) FROM workflows").fetchone()[0] == 1
        assert conn.execute(
            "SELECT well_id FROM vault_files WHERE file_name = 'w.las'"
        ).fetchone() == (None,)
        again = purge_trash(conn)
        assert again["wells"] == 0 and again["datasets"] == 0 and again["curves"] == 0
    finally:
        get_db.close()


def test_empty_trash_purges_dataset_dependents_and_keeps_well():
    """A trashed dataset takes its waveform/RCA/SCAL rows with it."""
    conn, ds1, parent_id, child_id = _seed_graph()
    try:
        user_id = conn.execute("SELECT user_id FROM users LIMIT 1").fetchone()[0]
        well_id = conn.execute("SELECT well_id FROM wells LIMIT 1").fetchone()[0]
        _seed_dependents(conn, well_id, ds1, user_id)
        hard_delete_dataset(conn, ds1)

        purged = purge_trash(conn)

        assert purged["wells"] == 0
        assert purged["datasets"] == 1
        assert purged["curves"] == 1
        for table in (
            "waveform_channels", "rca_basic_properties", "rca_extra_measurements",
            "scal_relative_permeability", "scal_curve_data", "scal_extra_measurements",
        ):
            assert conn.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0] == 0, table
        # Well-scoped dependents survive with the active well.
        for table in ("formation_tops", "deviation_surveys", "deviation_survey_data", "workflow_runs"):
            assert conn.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0] == 1, table
        assert conn.execute("SELECT COUNT(*) FROM wells").fetchone()[0] == 1
        assert conn.execute(
            "SELECT well_id FROM vault_files WHERE file_name = 'w.las'"
        ).fetchone() == (well_id,)
        assert list_trash_items(conn) == []
    finally:
        get_db.close()


def test_detached_lineage_lets_well_dependents_purge():
    """Formerly-retained trees purge; only the active descendant survives.

    Retention used to keep the doomed ancestor, its dataset, its well, and
    every dependent seeded under that well in trash forever. Empty Trash
    now detaches the link and purges the whole tree.
    """
    conn, ds1, parent_id, child_id = _seed_graph()
    try:
        user_id = conn.execute("SELECT user_id FROM users LIMIT 1").fetchone()[0]
        project_id = conn.execute("SELECT project_id FROM projects LIMIT 1").fetchone()[0]
        well_id = conn.execute("SELECT well_id FROM wells LIMIT 1").fetchone()[0]
        # Second, fully active well with a curve derived from doomed PARENT.
        conn.execute(
            "INSERT INTO wells (well_id, project_id, well_name, loaded_by)"
            " VALUES ('w2', ?, 'w2', ?)",
            [project_id, user_id],
        )
        conn.execute(
            "INSERT INTO datasets (dataset_id, well_id, dataset_name, dataset_type,"
            " depth_type, loaded_by) VALUES ('d3', 'w2', 'd3', 'raw', 'MD', ?)",
            [user_id],
        )
        conn.execute(
            "INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_type,"
            " unit, depth_from, depth_to, point_count, loaded_by, parent_curve_id)"
            " VALUES ('c4', 'd3', 'w2', 'LIVE-CHILD', 'raw', 'gAPI', 0, 100, 1, ?, ?)",
            [user_id, parent_id],
        )
        _seed_dependents(conn, well_id, ds1, user_id)
        soft_delete_well(conn, well_id)

        purged = purge_trash(conn)

        assert purged["wells"] == 1
        assert purged["datasets"] == 2
        assert purged["curves"] == 2
        assert purged["retained"] == {"wells": 0, "datasets": 0, "curves": 0}
        for table in (
            "formation_tops", "deviation_surveys", "deviation_survey_data",
            "workflow_runs", "waveform_channels", "rca_basic_properties",
            "rca_extra_measurements", "scal_relative_permeability",
            "scal_curve_data", "scal_extra_measurements",
            "zone_datasets", "zone_slots", "zone_edit_journal",
        ):
            assert conn.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0] == 0, table
        # The active derived curve survives with its lineage detached.
        assert conn.execute(
            "SELECT is_active, parent_curve_id FROM curves WHERE curve_name = 'LIVE-CHILD'"
        ).fetchone() == (True, None)
        assert conn.execute(
            "SELECT well_id FROM vault_files WHERE file_name = 'w.las'"
        ).fetchone() == (None,)
    finally:
        get_db.close()


def test_unhandled_dependent_raises_plain_english_error():
    """An unknown FK-dependent blocks the purge with a typed error, not a 500.

    If a future table foreign-keys into wells without purge support, the
    user gets an actionable 409 message and the well stays in trash.
    """
    conn, _, _, _ = _seed_graph()
    try:
        well_id = conn.execute("SELECT well_id FROM wells LIMIT 1").fetchone()[0]
        conn.execute(
            "CREATE TABLE rogue_notes (id TEXT PRIMARY KEY,"
            " well_id TEXT NOT NULL REFERENCES wells(well_id))"
        )
        conn.execute("INSERT INTO rogue_notes VALUES ('r1', ?)", [well_id])
        soft_delete_well(conn, well_id)

        with pytest.raises(TrashPurgeBlockedError) as excinfo:
            purge_trash(conn)
        assert "still referenced" in str(excinfo.value)

        # Earlier levels committed; the blocked well stays listed in trash.
        assert conn.execute("SELECT COUNT(*) FROM wells").fetchone()[0] == 1
        assert [i["type"] for i in list_trash_items(conn)] == ["well"]
    finally:
        get_db.close()


def test_empty_trash_purges_workflow_replaced_versions():
    """Overwritten curve versions purge instead of wedging the trash.

    Workflow overwrite (services/workflow_curve_output.py) deactivates the
    replaced curve and parents the new active version to it — no
    hard_delete_curve runs, so nothing detaches the link. The old version
    used to be retained forever as an ancestor of an active curve
    ("retained: N curve(s)", trash never emptying).
    """
    conn, ds1, parent_id, child_id = _seed_graph()
    try:
        user_id = conn.execute("SELECT user_id FROM users LIMIT 1").fetchone()[0]
        well_id = conn.execute("SELECT well_id FROM wells LIMIT 1").fetchone()[0]
        # Overwrite in place: old PARENT deactivated, new active version
        # parented to it — the exact shape workflow overwrite produces.
        conn.execute("UPDATE curves SET is_active = FALSE WHERE curve_id = ?", [parent_id])
        conn.execute(
            "INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_type,"
            " unit, depth_from, depth_to, point_count, loaded_by, parent_curve_id)"
            " VALUES ('v2', ?, ?, 'PARENT', 'workflow', 'gAPI', 0, 100, 3, ?, ?)",
            [ds1, well_id, user_id, parent_id],
        )
        # The new version carries data — the shape that used to crash
        # DuckDB's FK check on any in-place detach.
        for depth in (0.0, 1.0, 2.0):
            conn.execute(
                "INSERT INTO curve_data (curve_id, depth, depth_original, value,"
                " value_original, unit_original, quality_flag)"
                " VALUES ('v2', ?, ?, 2.5, 2.5, 'gAPI', 0)", [depth, depth],
            )
        assert [i["name"] for i in list_trash_items(conn)] == ["PARENT"]

        purged = purge_trash(conn)

        assert purged["curves"] == 1
        assert purged["retained"] == {"wells": 0, "datasets": 0, "curves": 0}
        assert list_trash_items(conn) == []
        # New version survives with its lineage detached and its data
        # intact; the active cross-dataset descendant (CHILD) is detached too.
        assert conn.execute(
            "SELECT parent_curve_id FROM curves WHERE curve_id = 'v2'"
        ).fetchone() == (None,)
        assert conn.execute(
            "SELECT COUNT(*) FROM curve_data WHERE curve_id = 'v2'"
        ).fetchone()[0] == 3
        assert conn.execute(
            "SELECT parent_curve_id FROM curves WHERE curve_id = ?", [child_id]
        ).fetchone() == (None,)
    finally:
        get_db.close()


def test_purge_heals_interrupted_data_shuttle():
    """A purge interrupted mid-shuttle recovers with no data loss.

    detach_lineage_link moves a data-carrying survivor's rows onto a twin
    before unlinking it. A crash right after the move leaves the data on
    the twin; the next purge (or project open) must return it before
    purging anything.
    """
    conn, ds1, parent_id, child_id = _seed_graph()
    try:
        user_id = conn.execute("SELECT user_id FROM users LIMIT 1").fetchone()[0]
        well_id = conn.execute("SELECT well_id FROM wells LIMIT 1").fetchone()[0]
        conn.execute("UPDATE curves SET is_active = FALSE WHERE curve_id = ?", [parent_id])
        conn.execute(
            "INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_type,"
            " unit, depth_from, depth_to, point_count, loaded_by, parent_curve_id)"
            " VALUES ('v2', ?, ?, 'PARENT', 'workflow', 'gAPI', 0, 100, 2, ?, ?)",
            [ds1, well_id, user_id, parent_id],
        )
        for depth in (0.0, 1.0):
            conn.execute(
                "INSERT INTO curve_data (curve_id, depth, depth_original, value,"
                " value_original, unit_original, quality_flag)"
                " VALUES ('v2', ?, ?, 2.5, 2.5, 'gAPI', 0)", [depth, depth],
            )
        # Simulate the crash: twin created, data moved onto it, survivor
        # not yet detached.
        twin_id = str(uuid.uuid4())
        conn.execute(
            "INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_type,"
            " unit, depth_from, depth_to, point_count, loaded_by, parent_curve_id,"
            " is_active, lifecycle_stage, processing_note)"
            " SELECT ?, dataset_id, well_id, curve_name, curve_type, unit, depth_from,"
            " depth_to, point_count, loaded_by, NULL, FALSE, 'purge-detach',"
            " 'purge-detach:v2' FROM curves WHERE curve_id = 'v2'",
            [twin_id],
        )
        conn.execute("UPDATE curve_data SET curve_id = ? WHERE curve_id = 'v2'", [twin_id])

        purged = purge_trash(conn)

        # Stranded rows returned, twin gone, old version purged, survivor whole.
        assert purged["curves"] == 1
        assert purged["retained"]["curves"] == 0
        assert conn.execute(
            "SELECT COUNT(*) FROM curves WHERE lifecycle_stage = 'purge-detach'"
        ).fetchone()[0] == 0
        assert conn.execute(
            "SELECT parent_curve_id FROM curves WHERE curve_id = 'v2'"
        ).fetchone() == (None,)
        assert conn.execute(
            "SELECT COUNT(*) FROM curve_data WHERE curve_id = 'v2'"
        ).fetchone()[0] == 2
        assert list_trash_items(conn) == []
    finally:
        get_db.close()


def test_project_open_heals_interrupted_data_shuttle():
    """Opening a project heals purge shuttles (migration wiring)."""
    conn, ds1, parent_id, child_id = _seed_graph()
    try:
        user_id = conn.execute("SELECT user_id FROM users LIMIT 1").fetchone()[0]
        well_id = conn.execute("SELECT well_id FROM wells LIMIT 1").fetchone()[0]
        conn.execute(
            "INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_type,"
            " unit, depth_from, depth_to, point_count, loaded_by)"
            " VALUES ('v2', ?, ?, 'OUT', 'raw', 'gAPI', 0, 100, 1, ?)",
            [ds1, well_id, user_id],
        )
        conn.execute(
            "INSERT INTO curve_data (curve_id, depth, depth_original, value,"
            " value_original, unit_original, quality_flag)"
            " VALUES ('v2', 0, 0, 1, 1, 'gAPI', 0)",
        )
        twin_id = str(uuid.uuid4())
        conn.execute(
            "INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_type,"
            " unit, depth_from, depth_to, point_count, loaded_by, parent_curve_id,"
            " is_active, lifecycle_stage, processing_note)"
            " SELECT ?, dataset_id, well_id, curve_name, curve_type, unit, depth_from,"
            " depth_to, point_count, loaded_by, NULL, FALSE, 'purge-detach',"
            " 'purge-detach:v2' FROM curves WHERE curve_id = 'v2'",
            [twin_id],
        )
        conn.execute("UPDATE curve_data SET curve_id = ? WHERE curve_id = 'v2'", [twin_id])

        run_migration(conn)

        assert conn.execute(
            "SELECT COUNT(*) FROM curves WHERE curve_id = ?", [twin_id]
        ).fetchone()[0] == 0
        assert conn.execute(
            "SELECT COUNT(*) FROM curve_data WHERE curve_id = 'v2'"
        ).fetchone()[0] == 1
    finally:
        get_db.close()
