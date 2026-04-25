"""Regression tests for project trash."""
from database.connection import get_db
from database.project_entities import (
    hard_delete_curve,
    hard_delete_dataset,
    list_trash_items,
    restore_trash_item,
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
