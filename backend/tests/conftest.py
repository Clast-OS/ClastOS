"""Shared fixtures for test suite."""
import os
import uuid
from datetime import datetime
from pathlib import Path
from typing import Any

import duckdb
import pytest
from fastapi.testclient import TestClient

from database.connection import get_db
from database.connection_project import set_active_project
from database.schema import init_schema

os.environ.setdefault("CLASTOS_DISABLE_BACKGROUND_TASKS", "1")

from main import app
from tests.crossplot_fixtures import build_curve_ids, insert_all_curves, insert_all_curve_data, insert_aliases


@pytest.fixture(scope="module")
def seeded_crossplot_project(tmp_path_factory: pytest.TempPathFactory) -> dict[str, Any]:
    project_path = tmp_path_factory.mktemp("crossplot_project")
    db_path = project_path / "project.duckdb"

    conn = duckdb.connect(str(db_path))
    init_schema(conn, lightweight=True)
    get_db.initialize(str(db_path))

    user_id = str(uuid.uuid4())
    project_id = str(uuid.uuid4())
    well_id = str(uuid.uuid4())
    well2_id = str(uuid.uuid4())
    dataset_id = str(uuid.uuid4())
    dataset2_id = str(uuid.uuid4())

    conn.execute(
        "INSERT INTO users (user_id, username, machine_name, role) VALUES (?, 'tester', 'test-machine', 'admin')",
        [user_id],
    )
    conn.execute(
        "INSERT INTO projects (project_id, project_name, coordinate_system, depth_reference, unit_system, created_by, software_version) VALUES (?, 'Crossplot Project', 'EPSG:4326', 'KB', 'm', ?, '0.1.0')",
        [project_id, user_id],
    )
    conn.execute("INSERT INTO wells (well_id, project_id, well_name, loaded_by) VALUES (?, ?, '15/9-19', ?)", [well_id, project_id, user_id])
    conn.execute("INSERT INTO wells (well_id, project_id, well_name, loaded_by) VALUES (?, ?, '31/2-7', ?)", [well2_id, project_id, user_id])
    conn.execute("INSERT INTO datasets (dataset_id, well_id, dataset_name, dataset_type, depth_from, depth_to, depth_type, loaded_by) VALUES (?, ?, 'Raw LAS', 'raw', 100.0, 102.0, 'MD', ?)", [dataset_id, well_id, user_id])
    conn.execute("INSERT INTO datasets (dataset_id, well_id, dataset_name, dataset_type, depth_from, depth_to, depth_type, loaded_by) VALUES (?, ?, 'Run 2', 'raw', 100.0, 102.0, 'MD', ?)", [dataset2_id, well2_id, user_id])

    curve_ids = build_curve_ids()
    insert_all_curves(conn, curve_ids, well_id, well2_id, dataset_id, dataset2_id, user_id)
    insert_all_curve_data(conn, curve_ids)
    insert_aliases(conn)

    set_active_project(project_id, str(project_path), "Crossplot Project")

    yield {
        "project_id": project_id, "project_path": str(project_path),
        "well_id": well_id, "well2_id": well2_id,
        "dataset_id": dataset_id, "dataset2_id": dataset2_id,
        "curve_ids": curve_ids, "user_id": user_id,
    }
    conn.close()
    get_db.close()


@pytest.fixture(scope="module")
def seeded_curves_project(tmp_path_factory: pytest.TempPathFactory) -> dict[str, Any]:
    project_path = tmp_path_factory.mktemp("curve_project")
    db_path = project_path / "project.duckdb"

    conn = duckdb.connect(str(db_path))
    init_schema(conn, lightweight=True)
    get_db.initialize(str(db_path))

    user_id = str(uuid.uuid4())
    project_id = str(uuid.uuid4())
    well_id = str(uuid.uuid4())
    dataset_id = str(uuid.uuid4())
    gr_curve_id = str(uuid.uuid4())
    rhob_curve_id = str(uuid.uuid4())

    conn.execute(
        "INSERT INTO users (user_id, username, machine_name, role) VALUES (?, 'tester', 'test-machine', 'admin')",
        [user_id],
    )
    conn.execute(
        "INSERT INTO projects (project_id, project_name, coordinate_system, depth_reference, unit_system, created_by, software_version) VALUES (?, 'Curve Project', 'EPSG:4326', 'KB', 'm', ?, '0.1.0')",
        [project_id, user_id],
    )
    conn.execute("INSERT INTO wells (well_id, project_id, well_name, loaded_by) VALUES (?, ?, '15/9-19', ?)", [well_id, project_id, user_id])
    conn.execute("INSERT INTO datasets (dataset_id, well_id, dataset_name, dataset_type, depth_from, depth_to, depth_type, loaded_by) VALUES (?, ?, '15-9-19_SR_COMP.LAS', 'raw', 100.0, 104.5, 'MD', ?)", [dataset_id, well_id, user_id])
    conn.execute("INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_name_original, curve_type, unit_original, unit, depth_from, depth_to, point_count, min_value, max_value, mean_value, loaded_by) VALUES (?, ?, ?, 'GR', 'GR', 'raw', 'GAPI', 'GAPI', 100.0, 104.5, 10, 10.0, 95.0, 47.5, ?)", [gr_curve_id, dataset_id, well_id, user_id])
    conn.execute("INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_name_original, curve_type, unit_original, unit, depth_from, depth_to, point_count, min_value, max_value, mean_value, loaded_by) VALUES (?, ?, ?, 'RHOB', 'RHOB', 'raw', 'G/C3', 'G/C3', 100.0, 104.5, 3, 2.2, 2.4, 2.3, ?)", [rhob_curve_id, dataset_id, well_id, user_id])

    for depth, value, qf in [(100.0, 10.0, 0), (100.5, 60.0, 0), (101.0, None, 3), (101.5, 25.0, 0), (102.0, 95.0, 0), (102.5, 15.0, 0), (103.0, 80.0, 0), (103.5, None, 3), (104.0, 55.0, 0), (104.5, 30.0, 0)]:
        conn.execute("INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) VALUES (?, ?, ?, ?, ?, 'GAPI', ?)", [gr_curve_id, depth, depth, value, value, qf])
    for depth, value, qf in [(100.0, 2.2, 0), (102.0, 2.3, 0), (104.0, 2.4, 0)]:
        conn.execute("INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) VALUES (?, ?, ?, ?, ?, 'G/C3', ?)", [rhob_curve_id, depth, depth, value, value, qf])

    set_active_project(project_id, str(project_path), "Curve Project")

    yield {"db_path": str(db_path), "project_id": project_id, "project_path": str(project_path), "well_id": well_id, "gr_curve_id": gr_curve_id}
    conn.close()
    get_db.close()


@pytest.fixture(scope="module")
def curves_client(seeded_curves_project: dict) -> TestClient:
    with TestClient(app) as test_client:
        get_db.initialize(seeded_curves_project["db_path"])
        set_active_project(seeded_curves_project["project_id"], seeded_curves_project["project_path"], "Curve Project")
        yield test_client


@pytest.fixture(scope="module")
def crossplot_client(seeded_crossplot_project: dict) -> TestClient:
    with TestClient(app) as test_client:
        get_db.initialize(str(Path(seeded_crossplot_project["project_path"]) / "project.duckdb"))
        set_active_project(seeded_crossplot_project["project_id"], seeded_crossplot_project["project_path"], "Crossplot Project")
        yield test_client


@pytest.fixture
def seeded_canvas_project(tmp_path: Path) -> dict[str, Any]:
    project_path = tmp_path / "canvas_project"
    project_path.mkdir()
    db_path = project_path / "project.duckdb"
    conn = duckdb.connect(str(db_path))
    init_schema(conn, lightweight=True)
    get_db.initialize(str(db_path))
    user_id = str(uuid.uuid4())
    project_id = str(uuid.uuid4())
    conn.execute("INSERT INTO users (user_id, username, machine_name, role) VALUES (?, 'tester', 'machine', 'admin')", [user_id])
    conn.execute("INSERT INTO projects (project_id, project_name, coordinate_system, depth_reference, unit_system, created_by, software_version) VALUES (?, 'Canvas Project', 'EPSG:4326', 'KB', 'm', ?, '0.1.0')", [project_id, user_id])
    set_active_project(project_id, str(project_path), "Canvas Project")
    yield {"db_path": str(db_path), "project_id": project_id, "project_path": str(project_path)}
    conn.close()
    get_db.close()


@pytest.fixture
def canvas_client(seeded_canvas_project: dict) -> TestClient:
    with TestClient(app) as test_client:
        get_db.initialize(seeded_canvas_project["db_path"])
        set_active_project(seeded_canvas_project["project_id"], seeded_canvas_project["project_path"], "Canvas Project")
        yield test_client


@pytest.fixture
def las_parser_db():
    """Fixture for LAS parser tests: seeds aliases and null registry."""
    get_db.initialize(':memory:')
    conn = get_db.get_connection()
    init_schema(conn, lightweight=True)
    conn.execute("INSERT INTO users (user_id, username, machine_name, role) VALUES ('u1', 'test', 'mach', 'admin')")
    conn.execute("INSERT INTO aliases (alias_id, original_name, standard_mnemonic, pwls_property_id, pwls_tool_class, confidence, source) VALUES ('a1', 'GAMMA', 'GR', '123', 'nuclear', 'high', 'pwls')")
    yield
    get_db.close()


@pytest.fixture
def display_defaults_conn():
    """Fixture for display defaults tests."""
    import duckdb
    connection = duckdb.connect(":memory:")
    init_schema(connection, lightweight=True)
    user_id = str(uuid.uuid4())
    project_id = str(uuid.uuid4())
    well_id = str(uuid.uuid4())
    dataset_id = str(uuid.uuid4())
    connection.execute("INSERT INTO users (user_id, username, machine_name, role) VALUES (?, 'tester', 'machine', 'admin')", [user_id])
    connection.execute("INSERT INTO projects (project_id, project_name, coordinate_system, depth_reference, unit_system, created_by, software_version) VALUES (?, 'Display Defaults', 'EPSG:4326', 'KB', 'm', ?, '0.1.0')", [project_id, user_id])
    connection.execute("INSERT INTO wells (well_id, project_id, well_name, loaded_by) VALUES (?, ?, 'Well A', ?)", [well_id, project_id, user_id])
    connection.execute("INSERT INTO datasets (dataset_id, well_id, dataset_name, dataset_type, depth_from, depth_to, depth_type, loaded_by) VALUES (?, ?, 'test.las', 'raw', 1000, 2000, 'MD', ?)", [dataset_id, well_id, user_id])
    def add_curve(curve_name: str) -> str:
        curve_id = str(uuid.uuid4())
        connection.execute("INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_name_original, curve_type, unit_original, unit, depth_from, depth_to, point_count, min_value, max_value, mean_value, loaded_by) VALUES (?, ?, ?, ?, ?, 'raw', 'UNIT', 'UNIT', 1000, 2000, 10, 1, 2, 1.5, ?)", [curve_id, dataset_id, well_id, curve_name, curve_name, user_id])
        return curve_id
    yield {"conn": connection, "well_id": well_id, "add_curve": add_curve}
    connection.close()
