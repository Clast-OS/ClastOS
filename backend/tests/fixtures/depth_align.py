"""Fixtures for manual depth-alignment tests.

Two wells: WP-1 holds a fine wireline GR (reference) and a coarser,
non-uniformly sampled MWD GR (target) with one null sample; WP-2 holds a
curve that must never be mixed into a WP-1 alignment.
"""
import shutil
import uuid

import duckdb
import pytest
from fastapi.testclient import TestClient

from database.connection import get_db
from database.connection_project import set_active_project
from database.schema import init_schema


@pytest.fixture(scope="module")
def depth_align_template(tmp_path_factory: pytest.TempPathFactory) -> dict[str, str]:
    project_path = tmp_path_factory.mktemp("depth_align_template")
    db_path = project_path / "project.duckdb"
    conn = duckdb.connect(str(db_path)); init_schema(conn, lightweight=True)
    user_id, project_id = str(uuid.uuid4()), str(uuid.uuid4())
    well_a, well_b = str(uuid.uuid4()), str(uuid.uuid4())
    ds_wl, ds_mwd, ds_b = str(uuid.uuid4()), str(uuid.uuid4()), str(uuid.uuid4())
    gr_wl, gr_mwd, gr_b = str(uuid.uuid4()), str(uuid.uuid4()), str(uuid.uuid4())
    conn.execute("INSERT INTO users (user_id, username, machine_name, role) VALUES (?, 'tester', 'machine', 'admin')", [user_id])
    conn.execute("INSERT INTO projects (project_id, project_name, coordinate_system, depth_reference, unit_system, created_by, software_version) VALUES (?, 'Depth Align', 'EPSG:4326', 'KB', 'm', ?, '0.1.0')", [project_id, user_id])
    conn.execute("INSERT INTO wells (well_id, project_id, well_name, loaded_by) VALUES (?, ?, 'WP-1', ?), (?, ?, 'WP-2', ?)", [well_a, project_id, user_id, well_b, project_id, user_id])
    conn.execute(
        "INSERT INTO datasets (dataset_id, well_id, dataset_name, dataset_type, depth_from, depth_to, depth_type, loaded_by) "
        "VALUES (?, ?, 'WIRELINE', 'log', 1000.0, 1005.0, 'MD', ?), (?, ?, 'MWD', 'log', 1000.0, 1005.0, 'MD', ?), (?, ?, 'MWD', 'log', 1000.0, 1001.0, 'MD', ?)",
        [ds_wl, well_a, user_id, ds_mwd, well_a, user_id, ds_b, well_b, user_id],
    )
    for curve_id, dataset_id, well_id, name, depth_from, depth_to, point_count, min_v, max_v, mean_v in [
        (gr_wl, ds_wl, well_a, 'GR_WL', 1000.0, 1005.0, 6, 1.0, 6.0, 3.5),
        (gr_mwd, ds_mwd, well_a, 'GR_MWD', 1000.0, 1005.0, 5, 20.0, 80.0, 50.0),
        (gr_b, ds_b, well_b, 'GR_MWD', 1000.0, 1001.0, 2, 5.0, 6.0, 5.5),
    ]:
        conn.execute(
            "INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_name_original, curve_type, unit_original, unit, depth_from, depth_to, point_count, min_value, max_value, mean_value, loaded_by) "
            "VALUES (?, ?, ?, ?, ?, 'raw', 'GAPI', 'GAPI', ?, ?, ?, ?, ?, ?, ?)",
            [curve_id, dataset_id, well_id, name, name, depth_from, depth_to, point_count, min_v, max_v, mean_v, user_id],
        )
    for depth, value in [(1000.0, 1.0), (1001.0, 2.0), (1002.0, 3.0), (1003.0, 4.0), (1004.0, 5.0), (1005.0, 6.0)]:
        conn.execute(
            "INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) VALUES (?, ?, ?, ?, ?, 'GAPI', 0)",
            [gr_wl, depth, depth, value, value],
        )
    for depth, value, flag in [(1000.0, 20.0, 0), (1000.5, 40.0, 0), (1002.0, None, 3), (1003.0, 60.0, 0), (1005.0, 80.0, 0)]:
        conn.execute(
            "INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) VALUES (?, ?, ?, ?, ?, 'GAPI', ?)",
            [gr_mwd, depth, depth, value, value, flag],
        )
    for depth, value in [(1000.0, 5.0), (1001.0, 6.0)]:
        conn.execute(
            "INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) VALUES (?, ?, ?, ?, ?, 'GAPI', 0)",
            [gr_b, depth, depth, value, value],
        )
    conn.close()
    return {
        "db_path": str(db_path), "project_id": project_id, "project_path": str(project_path),
        "well_a": well_a, "well_b": well_b, "gr_wl": gr_wl, "gr_mwd": gr_mwd, "gr_b": gr_b,
    }


@pytest.fixture
def depth_align_project(tmp_path, depth_align_template: dict[str, str]) -> dict[str, str]:
    project_path = tmp_path / "depth_align_project"; project_path.mkdir()
    db_path = project_path / "project.duckdb"
    shutil.copy2(depth_align_template["db_path"], db_path)
    return {**depth_align_template, "db_path": str(db_path), "project_path": str(project_path)}


@pytest.fixture
def depth_align_client(api_client: TestClient, depth_align_project: dict[str, str]) -> TestClient:
    get_db.initialize(depth_align_project["db_path"])
    set_active_project(depth_align_project["project_id"], depth_align_project["project_path"], "Depth Align")
    yield api_client
    get_db.close()
