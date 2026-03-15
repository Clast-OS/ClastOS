import pytest
import uuid
import duckdb
from database.connection import get_db
from database.auth_service import get_or_create_user, get_current_os_user, get_current_machine_name

@pytest.fixture
def db_conn():
    get_db.initialize(':memory:')
    conn = get_db.get_connection()
    yield conn
    get_db.close()

def test_create_user_on_first_call(db_conn):
    user = get_or_create_user(db_conn)
    assert user['username'] == get_current_os_user()
    assert user['machine_name'] == get_current_machine_name()
    assert user['role'] == 'admin'
    assert 'user_id' in user

def test_idempotency_same_user(db_conn):
    user1 = get_or_create_user(db_conn)
    user2 = get_or_create_user(db_conn)
    
    assert user1['user_id'] == user2['user_id']
    count = db_conn.execute("SELECT count(*) FROM users WHERE user_id != 'SYSTEM'").fetchone()[0]
    assert count == 1

def test_api_current_user(db_conn):
    # This test assumes the FastAPI app is configured to use get_db
    # and we can test the logic directly or via TestClient
    from fastapi.testclient import TestClient
    from main import app
    
    client = TestClient(app)
    response = client.get("/auth/current-user")
    assert response.status_code == 200
    data = response.json()
    assert data['username'] == get_current_os_user()
    assert 'user_id' in data
