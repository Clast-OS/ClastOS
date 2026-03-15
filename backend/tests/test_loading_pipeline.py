import os
import uuid

import pytest
from fastapi.testclient import TestClient

from database.connection import get_db
from main import app

client = TestClient(app)

@pytest.fixture
def test_project(tmp_path):
    project_path = str(tmp_path / "test_project")
    os.makedirs(project_path)
    # Initialize DB
    db_path = os.path.join(project_path, "project.duckdb")
    import duckdb
    from database.schema import init_schema
    conn = duckdb.connect(db_path)
    init_schema(conn)
    get_db.initialize(db_path)
    
    # Create a user and project
    user_id = str(uuid.uuid4())
    conn.execute("INSERT INTO users (user_id, username, machine_name, role) VALUES (?, 'tester', 'test-machine', 'admin')", [user_id])
    conn.execute("""
        INSERT INTO projects (project_id, project_name, coordinate_system, depth_reference, unit_system, created_by, software_version)
        VALUES (?, 'Test Project', 'EPSG:4326', 'KB', 'ft', ?, '0.1.0')
    """, [str(uuid.uuid4()), user_id])
    
    return project_path

def test_analyze_valid_las(test_project):
    # Prepare a mock LAS in vault
    vault_dir = os.path.join(test_project, "vault")
    os.makedirs(vault_dir, exist_ok=True)
    las_content = """~V
VERS. 2.0:
WRAP. NO:
~W
WELL. TEST WELL:
UWI. 12345:
~C
DEPT.M:
GR.GAPI:
~A
100.0 50.0
101.0 60.0
"""
    file_name = "test.las"
    file_path = os.path.join(vault_dir, file_name)
    with open(file_path, "w") as f:
        f.write(las_content)
        
    # Insert record into vault_files
    conn = get_db.get_connection()
    user_id = conn.execute("SELECT user_id FROM users LIMIT 1").fetchone()[0]
    # In vault.py, store_file uses 'vault/file_id.ext'
    conn.execute("""
        INSERT INTO vault_files (file_id, file_name, file_path, file_type, file_size_bytes, checksum_sha256, loaded_by)
        VALUES (?, ?, ?, 'LAS', 100, 'mock-hash', ?)
    """, ["test.las", "test.las", "vault/test.las", user_id])

    response = client.post("/load/analyze", json={
        "vault_file_path": "test.las",
        "project_path": test_project
    })
    
    assert response.status_code == 200
    data = response.json()
    assert data["parser_result"]["well_metadata"]["WELL"] == "TEST WELL"
    assert len(data["parser_result"]["curves"]) == 2
    assert data["duplicate_well"] is None

def test_commit_creates_records(test_project):
    vault_dir = os.path.join(test_project, "vault")
    os.makedirs(vault_dir, exist_ok=True)
    las_content = """~V
VERS. 2.0:
WRAP. NO:
~W
WELL. COMMIT WELL:
UWI. UWI-1:
~C
DEPT.M:
GR.GAPI:
~A
100.0 50.0
101.0 60.0
"""
    with open(os.path.join(vault_dir, "test.las"), "w") as handle:
        handle.write(las_content)

    # Ensure a vault record exists for the commit
    conn = get_db.get_connection()
    user_id = conn.execute("SELECT user_id FROM users LIMIT 1").fetchone()[0]
    conn.execute("""
        INSERT INTO vault_files (file_id, file_name, file_path, file_type, file_size_bytes, checksum_sha256, loaded_by)
        VALUES (?, ?, ?, 'LAS', 100, 'mock-hash', ?)
    """, ["test.las", "test.las", "vault/test.las", user_id])

    response = client.post("/load/commit", json={
        "project_path": test_project,
        "vault_file_path": "test.las",
        "filename": "test.las"
    })
    
    assert response.status_code == 200
    
    # Wait for background task
    # In FastAPITestClient, background tasks run synchronously
    
    # Re-fetch from DB
    well = conn.execute("SELECT well_name FROM wells WHERE uwi = 'UWI-1'").fetchone()
    assert well is not None
    assert well[0] == "COMMIT WELL"
    
    curve = conn.execute(
        "SELECT curve_name_original FROM curves WHERE curve_name_original = 'GR'"
    ).fetchone()
    assert curve is not None
    assert curve[0] == "GR"
    
    data_count = conn.execute(
        "SELECT count(*) FROM curve_data WHERE curve_id IN (SELECT curve_id FROM curves WHERE curve_name_original = 'GR')"
    ).fetchone()[0]
    assert data_count == 2
