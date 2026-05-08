import uuid

import duckdb
from fastapi.testclient import TestClient

from database.connection import get_db
from database.connection_project import set_active_project
from database.schema import init_schema
from main import app


def test_zone_edit_keeps_journal_json_serializable(tmp_path):
    project_path = tmp_path / "zones_project"
    project_path.mkdir()
    db_path = project_path / "project.duckdb"
    conn = duckdb.connect(str(db_path))
    init_schema(conn, lightweight=True)
    get_db.initialize(str(db_path))
    user_id = str(uuid.uuid4())
    project_id = str(uuid.uuid4())
    well_id = str(uuid.uuid4())
    conn.execute(
        "INSERT INTO users (user_id, username, machine_name, role) VALUES (?, 'tester', 'machine', 'admin')",
        [user_id],
    )
    conn.execute(
        "INSERT INTO projects (project_id, project_name, coordinate_system, depth_reference, unit_system, created_by, software_version) VALUES (?, 'Zones Project', 'EPSG:4326', 'KB', 'm', ?, '0.1.0')",
        [project_id, user_id],
    )
    conn.execute(
        "INSERT INTO wells (well_id, project_id, well_name, loaded_by) VALUES (?, ?, 'Well A', ?)",
        [well_id, project_id, user_id],
    )
    set_active_project(project_id, str(project_path), "Zones Project")
    with TestClient(app) as client:
        create = client.post("/zones/datasets", json={
            "well_id": well_id,
            "name": "Zonation",
            "kind": "zonation",
            "envelope_top_md": 1000.0,
            "envelope_base_md": 1100.0,
        })
        assert create.status_code == 200
        dataset = create.json()
        slot_id = dataset["slots"][0]["id"]
        edit = client.post(f"/zones/datasets/{dataset['id']}/edit", json={
            "ops": [{"op": "split", "slot_id": slot_id, "split_md": 1050.0}],
            "base_seq": dataset["seq"],
        })
        assert edit.status_code == 200
        body = edit.json()
        assert body["new_seq"] == 1
        assert len(body["slots"]) == 2
    conn.close()
    get_db.close()


def test_zone_dataset_persists_after_connection_restart(tmp_path):
    project_path = tmp_path / "zones_restart_project"
    project_path.mkdir()
    db_path = project_path / "project.duckdb"
    conn = duckdb.connect(str(db_path))
    init_schema(conn, lightweight=True)
    user_id = str(uuid.uuid4())
    project_id = str(uuid.uuid4())
    well_id = str(uuid.uuid4())
    conn.execute(
        "INSERT INTO users (user_id, username, machine_name, role) VALUES (?, 'tester', 'machine', 'admin')",
        [user_id],
    )
    conn.execute(
        "INSERT INTO projects (project_id, project_name, coordinate_system, depth_reference, unit_system, created_by, software_version) VALUES (?, 'Zones Project', 'EPSG:4326', 'KB', 'm', ?, '0.1.0')",
        [project_id, user_id],
    )
    conn.execute(
        "INSERT INTO wells (well_id, project_id, well_name, loaded_by) VALUES (?, ?, 'Well A', ?)",
        [well_id, project_id, user_id],
    )
    conn.close()
    with TestClient(app) as client:
        opened = client.post("/projects/open", json={"project_path": str(project_path)})
        assert opened.status_code == 200
        create = client.post("/zones/datasets", json={
            "well_id": well_id,
            "name": "zonation_1",
            "kind": "zonation",
            "envelope_top_md": 1000.0,
            "envelope_base_md": 1100.0,
        })
        assert create.status_code == 200
    with TestClient(app) as client:
        opened = client.post("/projects/open", json={"project_path": str(project_path)})
        assert opened.status_code == 200
        datasets = client.get(f"/zones/datasets?well_id={well_id}")
        assert datasets.status_code == 200
        assert [dataset["name"] for dataset in datasets.json()] == ["zonation_1"]
