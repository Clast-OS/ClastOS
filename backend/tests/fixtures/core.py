import pytest
from fastapi.testclient import TestClient
from main import app


@pytest.fixture(scope="session")
def api_client():
    with TestClient(app) as client:
        yield client
