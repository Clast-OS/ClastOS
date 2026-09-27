"""File-backed delete regression for datasets."""
import tempfile
import uuid

from database.connection import get_db
from database.project_entities import hard_delete_dataset
from database.schema import init_schema
from ontology.views import inventory_wells


def test_file_backed_dataset_delete_hides_version_chain():
    with tempfile.TemporaryDirectory() as tmp:
        path = f"{tmp}/project.duckdb"
        get_db.initialize(path)
        conn = get_db.get_connection()
        init_schema(conn)
        user_id, proj_id = str(uuid.uuid4()), str(uuid.uuid4())
        well_id, ds_id = str(uuid.uuid4()), str(uuid.uuid4())
        root, middle, leaf = (str(uuid.uuid4()) for _ in range(3))
        conn.execute("INSERT INTO users (user_id, username, machine_name, role) VALUES (?, 'u', 'm', 'admin')", [user_id])
        conn.execute("INSERT INTO projects (project_id, project_name, coordinate_system, depth_reference, unit_system, created_by, software_version) VALUES (?, 'p', '4326', 'KB', 'm', ?, '1.0')", [proj_id, user_id])
        conn.execute("INSERT INTO wells (well_id, project_id, well_name, loaded_by) VALUES (?, ?, 'w', ?)", [well_id, proj_id, user_id])
        conn.execute("INSERT INTO datasets (dataset_id, well_id, dataset_name, dataset_type, depth_type, loaded_by) VALUES (?, ?, 'Vsh_Results', 'workflow', 'MD', ?)", [ds_id, well_id, user_id])
        conn.execute("INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_type, unit, depth_from, depth_to, point_count, loaded_by, version_number) VALUES (?, ?, ?, 'Vsh_GR', 'raw', 'frac', 0, 100, 1, ?, 1)", [root, ds_id, well_id, user_id])
        conn.execute("INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_type, unit, depth_from, depth_to, point_count, loaded_by, parent_curve_id, version_number) VALUES (?, ?, ?, 'Vsh_GR', 'raw', 'frac', 0, 100, 1, ?, ?, 2)", [middle, ds_id, well_id, user_id, root])
        conn.execute("INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_type, unit, depth_from, depth_to, point_count, loaded_by, parent_curve_id, version_number) VALUES (?, ?, ?, 'Vsh_GR', 'raw', 'frac', 0, 100, 1, ?, ?, 3)", [leaf, ds_id, well_id, user_id, middle])
        assert hard_delete_dataset(conn, ds_id) == 'Vsh_Results'
        assert conn.execute("SELECT is_active FROM datasets WHERE dataset_id = ?", [ds_id]).fetchone() == (False,)
        assert conn.execute("SELECT COUNT(*) FROM curves WHERE dataset_id = ? AND is_active = TRUE", [ds_id]).fetchone() == (0,)
        assert inventory_wells(conn, proj_id)[0]["datasets"] == []
        get_db.close()
