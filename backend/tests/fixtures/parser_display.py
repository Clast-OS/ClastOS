import uuid

import duckdb
import pytest

from database.connection import get_db
from database.schema import init_schema


@pytest.fixture
def las_parser_db():
    get_db.initialize(":memory:")
    conn = get_db.get_connection(); init_schema(conn, lightweight=True)
    conn.execute("INSERT INTO users (user_id, username, machine_name, role) VALUES ('u1', 'test', 'mach', 'admin')")
    conn.execute("INSERT INTO aliases (alias_id, original_name, standard_mnemonic, pwls_property_id, pwls_tool_class, confidence, source) VALUES ('a1', 'GAMMA', 'GR', '123', 'nuclear', 'high', 'pwls')")
    yield
    get_db.close()


@pytest.fixture
def display_defaults_conn():
    conn = duckdb.connect(":memory:"); init_schema(conn, lightweight=True)
    user_id, project_id = str(uuid.uuid4()), str(uuid.uuid4())
    well_id, dataset_id = str(uuid.uuid4()), str(uuid.uuid4())
    conn.execute("INSERT INTO users (user_id, username, machine_name, role) VALUES (?, 'tester', 'machine', 'admin')", [user_id])
    conn.execute("INSERT INTO projects (project_id, project_name, coordinate_system, depth_reference, unit_system, created_by, software_version) VALUES (?, 'Display Defaults', 'EPSG:4326', 'KB', 'm', ?, '0.1.0')", [project_id, user_id])
    conn.execute("INSERT INTO wells (well_id, project_id, well_name, loaded_by) VALUES (?, ?, 'Well A', ?)", [well_id, project_id, user_id])
    conn.execute("INSERT INTO datasets (dataset_id, well_id, dataset_name, dataset_type, depth_from, depth_to, depth_type, loaded_by) VALUES (?, ?, 'test.las', 'raw', 1000, 2000, 'MD', ?)", [dataset_id, well_id, user_id])
    def add_curve(curve_name: str) -> str:
        curve_id = str(uuid.uuid4())
        conn.execute("INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_name_original, curve_type, unit_original, unit, depth_from, depth_to, point_count, min_value, max_value, mean_value, loaded_by) VALUES (?, ?, ?, ?, ?, 'raw', 'UNIT', 'UNIT', 1000, 2000, 10, 1, 2, 1.5, ?)", [curve_id, dataset_id, well_id, curve_name, curve_name, user_id])
        return curve_id
    yield {"conn": conn, "well_id": well_id, "add_curve": add_curve}
    conn.close()
