"""Regression tests for project trash."""
import uuid

from database.connection import get_db
from database.project_entities import (
    hard_delete_curve,
    hard_delete_dataset,
    list_trash_items,
    purge_trash,
    restore_trash_item,
    soft_delete_well,
)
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


def test_empty_trash_purges_inactive_tree_and_keeps_active():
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
        # Active curve parented by a doomed curve: the parent must be retained,
        # never force-removed under a live dependent.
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

        assert purged["datasets"] == 1
        assert purged["curves"] == 1
        assert purged["data_rows"] == 1
        assert purged["wells"] == 0
        # Well w stays trashed; PARENT/d1 were never individually deactivated,
        # so only the well row remains listed — with its data intact, no zombie.
        assert purged["retained"] == {"wells": 1, "datasets": 0, "curves": 0}
        assert sorted(r[0] for r in conn.execute("SELECT well_name FROM wells").fetchall()) == ["w", "w2"]
        assert sorted(r[0] for r in conn.execute("SELECT curve_name FROM curves").fetchall()) == ["KEPT", "LIVE-CHILD", "PARENT"]
        assert conn.execute("SELECT COUNT(*) FROM curve_data").fetchone()[0] == 1
        assert [i["name"] for i in list_trash_items(conn) if i["type"] == "well"] == ["w"]
        again = purge_trash(conn)
        assert again["wells"] == 0 and again["curves"] == 0 and again["data_rows"] == 0
        # Archive kept; the surviving well keeps its vault link.
        vault = conn.execute("SELECT well_id FROM vault_files WHERE file_name = 'w.las'").fetchone()
        assert vault == (well_id,)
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
