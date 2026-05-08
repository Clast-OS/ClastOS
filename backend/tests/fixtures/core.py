import pytest
from fastapi.testclient import TestClient
from main import app
from database.connection import get_db
from database.connection_project import set_active_project

@pytest.fixture
def api_client():
    with TestClient(app) as client:
        yield client
