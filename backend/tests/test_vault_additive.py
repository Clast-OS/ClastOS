"""Tests for vault additive storage behavior."""
import os
import pytest
from database.connection import get_db
from vault import vault


@pytest.fixture
def test_project(tmp_path):
    project_dir = tmp_path / "test_project"
    project_dir.mkdir()
    vault_dir = project_dir / "vault"
    vault_dir.mkdir()
    from database.schema import init_schema
    get_db.initialize(':memory:')
    init_schema(get_db.get_connection())
    get_db.get_connection().execute("INSERT INTO users (user_id, username, machine_name, role) VALUES ('test_user', 'tester', 'test_machine', 'admin')")
    return str(project_dir)


def test_vault_additive(test_project, tmp_path):
    source_file = tmp_path / "same.txt"
    content = b"Common content"
    source_file.write_bytes(content)
    r1 = vault.store_file(test_project, str(source_file), "test_user")
    r2 = vault.store_file(test_project, str(source_file), "test_user")
    assert r1['file_id'] != r2['file_id']
    assert r1['file_path'] != r2['file_path']
    assert r1['checksum_sha256'] == r2['checksum_sha256']
    assert os.path.exists(os.path.join(test_project, r1['file_path']))
    assert os.path.exists(os.path.join(test_project, r2['file_path']))
