import duckdb
from fastapi.testclient import TestClient

from database.connection import get_db
from main import app


def test_legacy_project_open_migrates_schema_for_startup_routes(tmp_path):
    project = tmp_path / "legacy"
    project.mkdir()
    conn = duckdb.connect(str(project / "project.duckdb"))
    conn.execute("CREATE TABLE users (user_id TEXT PRIMARY KEY, username TEXT NOT NULL, role TEXT NOT NULL)")
    conn.execute("CREATE TABLE projects (project_id TEXT PRIMARY KEY, project_name TEXT NOT NULL, coordinate_system TEXT NOT NULL, depth_reference TEXT NOT NULL, unit_system TEXT NOT NULL, created_by TEXT NOT NULL, software_version TEXT NOT NULL)")
    conn.execute("CREATE TABLE wells (well_id TEXT PRIMARY KEY, project_id TEXT NOT NULL, well_name TEXT NOT NULL, loaded_by TEXT NOT NULL)")
    conn.execute("CREATE TABLE datasets (dataset_id TEXT PRIMARY KEY, well_id TEXT NOT NULL, dataset_name TEXT NOT NULL, dataset_type TEXT NOT NULL, depth_type TEXT NOT NULL, loaded_by TEXT NOT NULL)")
    conn.execute("CREATE TABLE curves (curve_id TEXT PRIMARY KEY, dataset_id TEXT NOT NULL, well_id TEXT NOT NULL, curve_name TEXT NOT NULL, curve_type TEXT NOT NULL, unit TEXT NOT NULL, depth_from DOUBLE NOT NULL, depth_to DOUBLE NOT NULL, point_count INTEGER NOT NULL, loaded_by TEXT NOT NULL)")
    conn.execute("INSERT INTO users (user_id, username, role) VALUES ('u1', 'legacy-user', 'admin')")
    conn.execute("INSERT INTO projects (project_id, project_name, coordinate_system, depth_reference, unit_system, created_by, software_version) VALUES ('p1', 'Legacy Project', 'EPSG:4326', 'KB', 'm', 'u1', '0.1.0')")
    conn.execute("INSERT INTO wells (well_id, project_id, well_name, loaded_by) VALUES ('w1', 'p1', 'Legacy Well', 'u1')")
    conn.close()

    try:
        with TestClient(app) as client:
            opened = client.post("/projects/open", json={"project_path": str(project)})
            assert opened.status_code == 200
            assert opened.json()["project"]["well_count"] == 1
            assert client.get("/auth/current-user").status_code == 200
            wells = client.get("/projects/wells")
            assert wells.status_code == 200
            assert wells.json()["wells"][0]["well_name"] == "Legacy Well"
    finally:
        get_db.close()
