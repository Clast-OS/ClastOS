"""Regression tests for project-entity deletes."""
import uuid

from database.connection import get_db
from database.project_entities import hard_delete_curve, hard_delete_dataset
from database.schema import init_schema


def _seed_graph():
    get_db.initialize(':memory:')
    conn = get_db.get_connection()
    init_schema(conn)
    user_id, proj_id = str(uuid.uuid4()), str(uuid.uuid4())
    well_id, ds1, ds2 = (str(uuid.uuid4()) for _ in range(3))
    parent_id, child_id = str(uuid.uuid4()), str(uuid.uuid4())
    conn.execute("INSERT INTO users (user_id, username, machine_name, role) VALUES (?, 'u', 'm', 'admin')", [user_id])
    conn.execute("INSERT INTO projects (project_id, project_name, coordinate_system, depth_reference, unit_system, created_by, software_version) VALUES (?, 'p', '4326', 'KB', 'm', ?, '1.0')", [proj_id, user_id])
    conn.execute("INSERT INTO wells (well_id, project_id, well_name, loaded_by) VALUES (?, ?, 'w', ?)", [well_id, proj_id, user_id])
    conn.execute("INSERT INTO datasets (dataset_id, well_id, dataset_name, dataset_type, depth_type, loaded_by) VALUES (?, ?, 'd1', 'raw', 'MD', ?), (?, ?, 'd2', 'raw', 'MD', ?)", [ds1, well_id, user_id, ds2, well_id, user_id])
    conn.execute("INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_type, unit, depth_from, depth_to, point_count, loaded_by) VALUES (?, ?, ?, 'PARENT', 'raw', 'gAPI', 0, 100, 1, ?)", [parent_id, ds1, well_id, user_id])
    conn.execute("INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_type, unit, depth_from, depth_to, point_count, loaded_by, parent_curve_id) VALUES (?, ?, ?, 'CHILD', 'raw', 'gAPI', 0, 100, 1, ?, ?)", [child_id, ds2, well_id, user_id, parent_id])
    conn.execute("INSERT INTO depth_gaps (gap_id, curve_id, depth_from, depth_to, gap_type) VALUES (?, ?, 10, 20, 'missing')", [str(uuid.uuid4()), parent_id])
    return conn, ds1, parent_id, child_id


def _seed_chain():
    conn, dataset_id, parent_id, _ = _seed_graph()
    middle_id, leaf_id = str(uuid.uuid4()), str(uuid.uuid4())
    well_id = conn.execute("SELECT well_id FROM datasets WHERE dataset_id = ?", [dataset_id]).fetchone()[0]
    user_id = conn.execute("SELECT user_id FROM users LIMIT 1").fetchone()[0]
    conn.execute("INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_type, unit, depth_from, depth_to, point_count, loaded_by, parent_curve_id, version_number) VALUES (?, ?, ?, 'PARENT', 'raw', 'gAPI', 0, 100, 1, ?, ?, 2)", [middle_id, dataset_id, well_id, user_id, parent_id])
    conn.execute("INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_type, unit, depth_from, depth_to, point_count, loaded_by, parent_curve_id, version_number) VALUES (?, ?, ?, 'PARENT', 'raw', 'gAPI', 0, 100, 1, ?, ?, 3)", [leaf_id, dataset_id, well_id, user_id, middle_id])
    return conn, dataset_id, middle_id, leaf_id


def test_hard_delete_dataset_clears_parent_links_and_gaps():
    conn, dataset_id, parent_id, child_id = _seed_graph()
    try:
        assert hard_delete_dataset(conn, dataset_id) == 'd1'
        assert conn.execute("SELECT is_active FROM datasets WHERE dataset_id = ?", [dataset_id]).fetchone() == (False,)
        assert conn.execute("SELECT is_active FROM curves WHERE curve_id = ?", [parent_id]).fetchone() == (False,)
        assert conn.execute("SELECT parent_curve_id FROM curves WHERE curve_id = ?", [child_id]).fetchone() == (None,)
    finally:
        get_db.close()


def test_hard_delete_dataset_handles_same_dataset_lineage_chain():
    conn, dataset_id, _, _ = _seed_chain()
    try:
        assert hard_delete_dataset(conn, dataset_id) == 'd1'
        assert conn.execute("SELECT COUNT(*) FROM curves WHERE dataset_id = ? AND is_active = TRUE", [dataset_id]).fetchone() == (0,)
    finally:
        get_db.close()


def test_hard_delete_dataset_skips_already_deleted_curves():
    """A dataset whose curve was deleted first must still delete.

    Regression: dataset_curve_delete_order used to include inactive curves,
    so hard_delete_curve raised FileNotFoundError on the already-deleted one
    and the dataset stayed active forever (404 "Dataset not found").
    """
    conn, dataset_id, _, _ = _seed_graph()
    try:
        well_id = conn.execute("SELECT well_id FROM datasets WHERE dataset_id = ?", [dataset_id]).fetchone()[0]
        user_id = conn.execute("SELECT user_id FROM users LIMIT 1").fetchone()[0]
        gone_id = str(uuid.uuid4())
        conn.execute(
            "INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_type, unit, depth_from, depth_to, point_count, loaded_by) VALUES (?, ?, ?, 'GONE', 'raw', 'gAPI', 0, 100, 1, ?)",
            [gone_id, dataset_id, well_id, user_id],
        )
        hard_delete_curve(conn, gone_id)
        assert hard_delete_dataset(conn, dataset_id) == 'd1'
        assert conn.execute("SELECT is_active FROM datasets WHERE dataset_id = ?", [dataset_id]).fetchone() == (False,)
        assert conn.execute("SELECT COUNT(*) FROM curves WHERE dataset_id = ? AND is_active = TRUE", [dataset_id]).fetchone() == (0,)
    finally:
        get_db.close()


def test_hard_delete_curve_clears_parent_links():
    conn, _, parent_id, child_id = _seed_graph()
    try:
        assert hard_delete_curve(conn, parent_id) == 'PARENT'
        assert conn.execute("SELECT is_active FROM curves WHERE curve_id = ?", [parent_id]).fetchone() == (False,)
        assert conn.execute("SELECT parent_curve_id FROM curves WHERE curve_id = ?", [child_id]).fetchone() == (None,)
    finally:
        get_db.close()


def test_hard_delete_curve_detaches_data_carrying_descendant():
    """Deleting a curve with a data-carrying descendant must not crash.

    The old in-place detach (UPDATE parent_curve_id) violates DuckDB 1.4.4's
    FK check whenever the descendant holds curve_data rows — an UPDATE on
    an FK column of a row with child rows is rejected. The shuttle detach
    clears the link without ever touching the descendant's data.
    """
    conn, dataset_id, parent_id, child_id = _seed_graph()
    try:
        conn.execute(
            "INSERT INTO curve_data (curve_id, depth, depth_original, value,"
            " value_original, unit_original, quality_flag)"
            " VALUES (?, 0, 0, 1, 1, 'gAPI', 0)", [child_id],
        )
        assert hard_delete_curve(conn, parent_id) == 'PARENT'
        assert conn.execute(
            "SELECT parent_curve_id FROM curves WHERE curve_id = ?", [child_id]
        ).fetchone() == (None,)
        assert conn.execute(
            "SELECT COUNT(*) FROM curve_data WHERE curve_id = ?", [child_id]
        ).fetchone()[0] == 1
    finally:
        get_db.close()
