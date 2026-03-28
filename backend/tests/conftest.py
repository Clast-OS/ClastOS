"""Shared fixtures for crossplot test suite."""
import uuid
from pathlib import Path
from typing import Any

import duckdb
import pytest

from database.connection import get_db, set_active_project
from database.schema import init_schema
from tests.crossplot_fixtures import build_curve_ids, insert_all_curves, insert_all_curve_data, insert_aliases


@pytest.fixture
def seeded_crossplot_project(tmp_path: Path) -> dict[str, Any]:
    project_path = tmp_path / "crossplot_project"
    project_path.mkdir()
    db_path = project_path / "project.duckdb"

    conn = duckdb.connect(str(db_path))
    init_schema(conn)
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

    return {
        "project_id": project_id, "well_id": well_id, "well2_id": well2_id,
        "dataset_id": dataset_id, "dataset2_id": dataset2_id,
        "curve_ids": curve_ids, "user_id": user_id,
    }
