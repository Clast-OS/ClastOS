import uuid
from datetime import datetime
from importlib import reload

import duckdb
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from database.connection import get_db, set_active_project
from database.schema import init_schema
from main import app


@pytest.fixture
def seeded_project(tmp_path):
    project_path = tmp_path / "curve_project"
    project_path.mkdir()
    db_path = project_path / "project.duckdb"

    conn = duckdb.connect(str(db_path))
    init_schema(conn)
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
        """
        INSERT INTO projects (
            project_id, project_name, coordinate_system, depth_reference, unit_system, created_by, software_version
        )
        VALUES (?, 'Curve Project', 'EPSG:4326', 'KB', 'm', ?, '0.1.0')
        """,
        [project_id, user_id],
    )
    conn.execute(
        """
        INSERT INTO wells (well_id, project_id, well_name, loaded_by)
        VALUES (?, ?, '15/9-19', ?)
        """,
        [well_id, project_id, user_id],
    )
    conn.execute(
        """
        INSERT INTO datasets (
            dataset_id, well_id, dataset_name, dataset_type, depth_from, depth_to, depth_type, loaded_by
        )
        VALUES (?, ?, '15-9-19_SR_COMP.LAS', 'raw', 100.0, 104.5, 'MD', ?)
        """,
        [dataset_id, well_id, user_id],
    )
    conn.execute(
        """
        INSERT INTO curves (
            curve_id, dataset_id, well_id, curve_name, curve_name_original, curve_type, unit_original, unit,
            depth_from, depth_to, point_count, min_value, max_value, mean_value, loaded_by
        )
        VALUES (?, ?, ?, 'GR', 'GR', 'raw', 'GAPI', 'GAPI', 100.0, 104.5, 10, 10.0, 95.0, 47.5, ?)
        """,
        [gr_curve_id, dataset_id, well_id, user_id],
    )
    conn.execute(
        """
        INSERT INTO curves (
            curve_id, dataset_id, well_id, curve_name, curve_name_original, curve_type, unit_original, unit,
            depth_from, depth_to, point_count, min_value, max_value, mean_value, loaded_by
        )
        VALUES (?, ?, ?, 'RHOB', 'RHOB', 'raw', 'G/C3', 'G/C3', 100.0, 104.5, 3, 2.2, 2.4, 2.3, ?)
        """,
        [rhob_curve_id, dataset_id, well_id, user_id],
    )

    gr_rows = [
        (100.0, 10.0, 0),
        (100.5, 60.0, 0),
        (101.0, None, 3),
        (101.5, 25.0, 0),
        (102.0, 95.0, 0),
        (102.5, 15.0, 0),
        (103.0, 80.0, 0),
        (103.5, None, 3),
        (104.0, 55.0, 0),
        (104.5, 30.0, 0),
    ]
    for depth, value, quality_flag in gr_rows:
        conn.execute(
            """
            INSERT INTO curve_data (
                curve_id, depth, depth_original, value, value_original, unit_original, quality_flag
            )
            VALUES (?, ?, ?, ?, ?, 'GAPI', ?)
            """,
            [gr_curve_id, depth, depth, value, value, quality_flag],
        )

    rhob_rows = [
        (100.0, 2.2, 0),
        (102.0, 2.3, 0),
        (104.0, 2.4, 0),
    ]
    for depth, value, quality_flag in rhob_rows:
        conn.execute(
            """
            INSERT INTO curve_data (
                curve_id, depth, depth_original, value, value_original, unit_original, quality_flag
            )
            VALUES (?, ?, ?, ?, ?, 'G/C3', ?)
            """,
            [rhob_curve_id, depth, depth, value, value, quality_flag],
        )

    set_active_project(project_id, str(project_path), "Curve Project")

    yield {
        "db_path": str(db_path),
        "project_id": project_id,
        "project_path": str(project_path),
        "well_id": well_id,
        "gr_curve_id": gr_curve_id,
    }

    conn.close()
    get_db.close()


@pytest.fixture
def client(seeded_project):
    with TestClient(app) as test_client:
        get_db.initialize(seeded_project["db_path"])
        set_active_project(
            seeded_project["project_id"],
            seeded_project["project_path"],
            "Curve Project",
        )
        yield test_client


def test_get_curves_for_well(client, seeded_project):
    response = client.get("/curves", params={"well_id": seeded_project["well_id"]})

    assert response.status_code == 200
    data = response.json()
    assert len(data) == 2
    assert data[0]["curve_name"] == "GR"
    assert data[0]["dataset_name"] == "15-9-19_SR_COMP.LAS"
    assert data[0]["depth_type"] == "MD"


def test_get_curve_data(client, seeded_project):
    response = client.get(f"/curve-data/{seeded_project['gr_curve_id']}")

    assert response.status_code == 200
    data = response.json()
    assert data["curve_name"] == "GR"
    assert data["point_count"] == 10
    assert data["depth"][0] == 100.0
    assert data["value"][0] == 10.0
    assert data["value"][2] is None
    assert data["quality_flags"][2] == 3
    assert data["null_count"] == 2
    assert data["sampled"] is False


def test_get_curve_data_with_depth_range(client, seeded_project):
    response = client.get(
        f"/curve-data/{seeded_project['gr_curve_id']}",
        params={"depth_from": 101.0, "depth_to": 103.0},
    )

    assert response.status_code == 200
    data = response.json()
    assert data["depth_from"] == 101.0
    assert data["depth_to"] == 103.0
    assert data["depth"] == [101.0, 101.5, 102.0, 102.5, 103.0]
    assert data["value"] == [None, 25.0, 95.0, 15.0, 80.0]


def test_get_curve_data_downsampling(client, seeded_project):
    response = client.get(
        f"/curve-data/{seeded_project['gr_curve_id']}",
        params={"max_points": 4},
    )

    assert response.status_code == 200
    data = response.json()
    assert data["sampled"] is True
    assert len(data["depth"]) <= 4
    assert len(data["value"]) == len(data["depth"])
    assert data["sample_ratio"] >= 2.0
    assert 95.0 in [value for value in data["value"] if value is not None]
    assert 10.0 in [value for value in data["value"] if value is not None]


def test_get_well_depth_range(client, seeded_project):
    response = client.get(f"/wells/{seeded_project['well_id']}/depth-range")

    assert response.status_code == 200
    data = response.json()
    assert data["well_name"] == "15/9-19"
    assert data["depth_from"] == 100.0
    assert data["depth_to"] == 104.5
    assert data["unit_system"] == "M"
    assert data["primary_curve_count"] == 2


def test_get_admin_pwls_status(client):
    conn = get_db.get_connection()
    conn.execute(
        """
        INSERT INTO pwls_properties (
            property_id, property_name, quantity_type, base_unit, description, last_synced
        )
        VALUES ('gamma_ray_test', 'Gamma Ray Test', 'gamma_ray', 'GAPI', 'test', ?)
        """,
        [datetime(2026, 3, 7, 10, 32, 0)],
    )

    response = client.get("/admin/pwls-status")

    assert response.status_code == 200
    data = response.json()
    assert data["properties_count"] >= 1
    assert data["aliases_count"] >= 1
    assert data["display_defaults_count"] >= 1
    assert data["last_synced"] is not None


def test_post_admin_pwls_sync(client, monkeypatch):
    from services import curve_service as curve_service_module

    def fake_sync_pwls_properties(conn):
        conn.execute(
            """
            INSERT OR REPLACE INTO pwls_properties (
                property_id, property_name, quantity_type, base_unit, description, last_synced
            )
            VALUES ('pwls_sync_test', 'PWLS Sync Test', 'gamma_ray', 'GAPI', 'test', ?)
            """,
            [datetime(2026, 3, 7, 10, 32, 0)],
        )
        return {"synced": 1, "failed": False, "error": None}

    monkeypatch.setattr(curve_service_module, "sync_pwls_properties", fake_sync_pwls_properties)

    response = client.post("/admin/pwls-sync")

    assert response.status_code == 200
    data = response.json()
    assert data["synced"] == 1
    assert data["failed"] is False
    assert data["error"] is None
    assert data["properties_count"] >= 1
    assert data["last_synced"] is not None


def test_dev_set_active_project_development_only(monkeypatch, seeded_project):
    monkeypatch.setenv("CLASTOS_ENV", "development")

    from api import curves as curves_module

    reload(curves_module)
    app = FastAPI()
    app.include_router(curves_module.router)

    with TestClient(app) as test_client:
        response = test_client.post(
            "/dev/set-active-project",
            json={"project_path": seeded_project["project_path"]},
        )

    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "success"
    assert data["project_path"] == seeded_project["project_path"]
    assert data["project_name"] == "Curve Project"

    monkeypatch.delenv("CLASTOS_ENV", raising=False)
    reload(curves_module)
    app_without_dev = FastAPI()
    app_without_dev.include_router(curves_module.router)

    with TestClient(app_without_dev) as test_client:
        missing_response = test_client.post(
            "/dev/set-active-project",
            json={"project_path": seeded_project["project_path"]},
        )

    assert missing_response.status_code == 404
