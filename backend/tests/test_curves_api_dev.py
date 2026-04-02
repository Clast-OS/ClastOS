"""Tests for dev endpoint: /dev/set-active-project."""
from importlib import reload

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient


def test_dev_set_active_project_development_only(monkeypatch, seeded_curves_project):
    monkeypatch.setenv("CLASTOS_ENV", "development")
    from api import curves as curves_module
    reload(curves_module)
    test_app = FastAPI()
    test_app.include_router(curves_module.router)
    with TestClient(test_app) as test_client:
        response = test_client.post(
            "/dev/set-active-project",
            json={"project_path": seeded_curves_project["project_path"]},
        )
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "success"
    assert data["project_path"] == seeded_curves_project["project_path"]
    assert data["project_name"] == "Curve Project"
    monkeypatch.delenv("CLASTOS_ENV", raising=False)
    reload(curves_module)
    app_without_dev = FastAPI()
    app_without_dev.include_router(curves_module.router)
    with TestClient(app_without_dev) as test_client:
        missing_response = test_client.post(
            "/dev/set-active-project",
            json={"project_path": seeded_curves_project["project_path"]},
        )
    assert missing_response.status_code == 404
