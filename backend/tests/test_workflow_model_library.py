from uuid import uuid4

from fastapi.testclient import TestClient

from database.connection import get_db
from database.schema import init_schema
from database.connection_project import set_active_project
from main import app


client = TestClient(app)


def seed_project() -> None:
    get_db.initialize(":memory:", force=True)
    conn = get_db.get_connection()
    init_schema(conn, lightweight=True)
    conn.execute(
        "INSERT INTO users (user_id, username, machine_name, role) VALUES "
        "('tester', 'test', 'test-mach', 'admin')"
    )
    conn.execute(
        "INSERT INTO projects (project_id, project_name, coordinate_system, depth_reference, "
        "unit_system, created_by, software_version) VALUES "
        "('project-1', 'Test Project', 'EPSG:4326', 'KB', 'm', 'tester', '0.1.0')"
    )
    set_active_project("project-1", "/tmp/project-1", "Test Project")


def _model_payload() -> dict:
    return {
        "algorithm": "extratrees",
        "feature_names": ["gamma_ray"],
        "target": "DT",
        "target_unit": "us/ft",
        "log_flags": [False],
        "estimator": "blob",
    }


def test_saved_model_roundtrip():
    seed_project()
    model_id = str(uuid4())
    saved = client.put(
        f"/workflow/models/{model_id}",
        json={
            "model_id": model_id,
            "name": "DT from A-1",
            "model_json": _model_payload(),
            "summary_json": {"rmse": 2.5, "r2": 0.95},
        },
    )
    assert saved.status_code == 200, saved.text
    assert saved.json()["algorithm"] == "extratrees"

    listed = client.get("/workflow/models")
    assert listed.status_code == 200
    assert [item["model_id"] for item in listed.json()] == [model_id]

    fetched = client.get(f"/workflow/models/{model_id}")
    assert fetched.status_code == 200
    document = fetched.json()
    assert document["model_json"]["target"] == "DT"
    assert document["summary_json"]["rmse"] == 2.5

    updated = client.put(
        f"/workflow/models/{model_id}",
        json={
            "model_id": model_id,
            "name": "Renamed model",
            "model_json": _model_payload(),
            "summary_json": None,
        },
    )
    assert updated.status_code == 200
    assert updated.json()["name"] == "Renamed model"

    deleted = client.delete(f"/workflow/models/{model_id}")
    assert deleted.status_code == 200
    missing = client.get(f"/workflow/models/{model_id}")
    assert missing.status_code == 404


def test_saved_models_are_scoped_per_project():
    seed_project()
    model_id = str(uuid4())
    client.put(
        f"/workflow/models/{model_id}",
        json={"model_id": model_id, "name": "M", "model_json": _model_payload()},
    )
    listed = client.get("/workflow/models")
    assert [item["model_id"] for item in listed.json()] == [model_id]
