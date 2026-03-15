import os
import pytest
import shutil
import hashlib
from database.connection import get_db
from vault import vault

@pytest.fixture
def test_project(tmp_path):
    project_dir = tmp_path / "test_project"
    project_dir.mkdir()
    vault_dir = project_dir / "vault"
    vault_dir.mkdir()
    
    # Initialize in-memory DB and schema
    from database.schema import init_schema
    get_db.initialize(':memory:')
    init_schema(get_db.get_connection())
    
    # Mock user
    get_db.get_connection().execute("INSERT INTO users (user_id, username, machine_name, role) VALUES ('test_user', 'tester', 'test_machine', 'admin')")
    
    return str(project_dir)

def create_sample_file(path, content):
    with open(path, 'wb') as f:
        f.write(content)

def test_store_file_integrity(test_project, tmp_path):
    source_file = tmp_path / "test.las"
    content = b"~V\n1.2\n~W\nNAME: TEST\n"
    create_sample_file(source_file, content)
    
    record = vault.store_file(test_project, str(source_file), "test_user")
    
    vault_path = os.path.join(test_project, record['file_path'])
    assert os.path.exists(vault_path)
    
    with open(vault_path, 'rb') as f:
        assert f.read() == content
        
    assert record['file_type'] == 'las'
    assert record['file_size_bytes'] == len(content)
    assert record['checksum_sha256'] == hashlib.sha256(content).hexdigest()

def test_file_type_detection(tmp_path):
    types = {
        "test.las": b"~V 2.0\n~W",
        "test.pdf": b"%PDF-1.4\n%%EOF",
        "test_ascii.txt": b"Hello world, this is text.",
        "test_dlis.dlis": b"\x20\x00\x00\x00"
    }
    
    for name, content in types.items():
        path = tmp_path / name
        create_sample_file(path, content)
        detected = vault.detect_file_type(str(path))
        
        if "las" in name: assert detected == 'las'
        elif "pdf" in name: assert detected == 'pdf'
        elif "ascii" in name: assert detected == 'ascii'
        elif "dlis" in name: assert detected == 'dlis'

def test_verify_file(test_project, tmp_path):
    source_file = tmp_path / "integrity.txt"
    content = b"Immutable data"
    create_sample_file(source_file, content)
    
    record = vault.store_file(test_project, str(source_file), "test_user")
    file_id = record['file_id']
    
    # Initial verification
    assert vault.verify_file(test_project, file_id) is True
    
    # Manual corruption
    vault_path = os.path.join(test_project, record['file_path'])
    with open(vault_path, 'wb') as f:
        f.write(b"Corrupted data")
        
    assert vault.verify_file(test_project, file_id) is False

def test_vault_additive(test_project, tmp_path):
    source_file = tmp_path / "same.txt"
    content = b"Common content"
    create_sample_file(source_file, content)
    
    # Store twice
    r1 = vault.store_file(test_project, str(source_file), "test_user")
    r2 = vault.store_file(test_project, str(source_file), "test_user")
    
    assert r1['file_id'] != r2['file_id']
    assert r1['file_path'] != r2['file_path']
    assert r1['checksum_sha256'] == r2['checksum_sha256']
    
    # Verify both exist
    assert os.path.exists(os.path.join(test_project, r1['file_path']))
    assert os.path.exists(os.path.join(test_project, r2['file_path']))
