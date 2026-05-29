from __future__ import annotations

import shutil
import uuid
from pathlib import Path

import duckdb
import pytest
from fastapi.testclient import TestClient

from database.connection import get_db
from database.connection_project import set_active_project
from database.schema import init_schema


@pytest.fixture(scope="session")
def workflow_template_project(tmp_path_factory: pytest.TempPathFactory):
    path = tmp_path_factory.mktemp("workflow_template")
    db_path = path / "project.duckdb"
    conn = duckdb.connect(str(db_path))
    init_schema(conn, lightweight=True)
    user_id, project_id = str(uuid.uuid4()), str(uuid.uuid4())
    well1, well2 = str(uuid.uuid4()), str(uuid.uuid4())
    ds1, ds2 = str(uuid.uuid4()), str(uuid.uuid4())
    gr1, gr2 = str(uuid.uuid4()), str(uuid.uuid4())
    conn.execute("INSERT INTO users (user_id, username, machine_name, role) VALUES (?, 'tester', 'host', 'admin')", [user_id])
    conn.execute("INSERT INTO projects (project_id, project_name, coordinate_system, depth_reference, unit_system, created_by, software_version) VALUES (?, 'Workflow', 'EPSG:4326', 'KB', 'm', ?, '0.1.0')", [project_id, user_id])
    conn.execute("INSERT INTO wells (well_id, project_id, well_name, field, loaded_by) VALUES (?, ?, 'A-1', 'ORITO', ?), (?, ?, 'B-1', 'ORITO', ?)", [well1, project_id, user_id, well2, project_id, user_id])
    conn.execute("INSERT INTO datasets (dataset_id, well_id, dataset_name, dataset_type, depth_from, depth_to, depth_type, loaded_by) VALUES (?, ?, 'FINAL', 'log', 1000, 1002, 'MD', ?), (?, ?, 'FINAL', 'log', 1000, 1002, 'MD', ?)", [ds1, well1, user_id, ds2, well2, user_id])
    conn.execute("INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_name_original, curve_type, unit_original, unit, depth_from, depth_to, point_count, min_value, max_value, mean_value, loaded_by) VALUES (?, ?, ?, 'GAMMA', 'GAMMA', 'raw', 'GAPI', 'GAPI', 1000, 1002, 5, 10, 90, 50, ?), (?, ?, ?, 'GAMMA', 'GAMMA', 'raw', 'GAPI', 'GAPI', 1000, 1002, 5, 20, 100, 60, ?)", [gr1, ds1, well1, user_id, gr2, ds2, well2, user_id])
    conn.execute("INSERT INTO aliases (alias_id, original_name, mnemonic, standard_mnemonic, quantity_type, confidence, source) VALUES (?, 'GAMMA', 'GAMMA', 'GR', 'gamma_ray', 'high', 'pwls')", [str(uuid.uuid4())])
    for curve_id, offset in [(gr1, 0.0), (gr2, 10.0)]:
        for idx, value in enumerate([10.0, 25.0, 55.0, 75.0, 90.0]):
            depth = 1000.0 + (0.5 * idx)
            conn.execute("INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) VALUES (?, ?, ?, ?, ?, 'GAPI', 0)", [curve_id, depth, depth, value + offset, value + offset])
    conn.execute("INSERT INTO formation_tops (top_id, well_id, formation_name, top_depth_md, base_depth_md, interpreter, interpretation_date) VALUES (?, ?, 'ORITO_SAND', 1000.5, 1001.5, ?, CURRENT_DATE)", [str(uuid.uuid4()), well1, user_id])
    conn.close()
    return {"db_path": str(db_path), "project_id": project_id}


@pytest.fixture
def workflow_client(api_client: TestClient, tmp_path: Path, workflow_template_project: dict[str, str]):
    path = tmp_path / "workflow_project"
    path.mkdir()
    db_path = path / "project.duckdb"
    shutil.copy2(workflow_template_project["db_path"], db_path)
    get_db.initialize(str(db_path))
    set_active_project(workflow_template_project["project_id"], str(path), "Workflow")
    yield api_client
    get_db.close()
