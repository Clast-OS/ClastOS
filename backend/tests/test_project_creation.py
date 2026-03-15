import os
import shutil
import pytest
import uuid
import json
from database.connection import get_db
from database.project_service import initialize_project_folder

@pytest.fixture
def temp_project_dir():
    dir_path = os.path.join(os.getcwd(), 'test_project_' + str(uuid.uuid4())[:8])
    yield dir_path
    if os.path.exists(dir_path):
        shutil.rmtree(dir_path)

def test_project_creation_folders(temp_project_dir):
    user_id = str(uuid.uuid4())
    project_id = initialize_project_folder(temp_project_dir, "Test Project", "4326", "m", user_id)
    
    assert os.path.exists(temp_project_dir)
    for sub in ['vault', 'metadata', 'audit', 'exports', 'reports', 'plugins']:
        assert os.path.exists(os.path.join(temp_project_dir, sub))
        
    assert os.path.exists(os.path.join(temp_project_dir, 'project.duckdb'))
    assert os.path.exists(os.path.join(temp_project_dir, 'project.lock'))

def test_project_record_inserted(temp_project_dir):
    user_id = str(uuid.uuid4())
    project_id = initialize_project_folder(temp_project_dir, "Metadata Test", "32631", "ft", user_id)
    
    conn = get_db.get_connection()
    res = conn.execute("SELECT project_name, coordinate_system, unit_system FROM projects WHERE project_id = ?", [project_id]).fetchone()
    
    assert res[0] == "Metadata Test"
    # Result res[1] is the standard_mnemonic or EPSG code as text
    assert res[1] == "32631"
    assert res[2] == "ft"

def test_project_lock_content(temp_project_dir):
    user_id = str(uuid.uuid4())
    project_id = initialize_project_folder(temp_project_dir, "Lock Test", "4326", "m", user_id)
    
    lock_path = os.path.join(temp_project_dir, 'project.lock')
    with open(lock_path, 'r') as f:
        data = json.load(f)
        
    assert data['user_id'] == user_id
    assert 'username' in data
    assert 'machine_name' in data
    assert 'opened_at' in data
