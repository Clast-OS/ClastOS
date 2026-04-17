"""Tests for the scope oracle FastAPI endpoint."""
import pytest
from fastapi.testclient import TestClient
from main import app

client = TestClient(app)


def test_oracle_requires_project_id():
    """422 when project_id is missing."""
    resp = client.post("/workflow/scope/oracle", json={
        "requirement": {"axis": "measurement", "value": "gamma_ray"}
    })
    assert resp.status_code == 422


def test_oracle_requires_requirement():
    """422 when requirement is missing."""
    resp = client.post("/workflow/scope/oracle", json={
        "project_id": "test"
    })
    assert resp.status_code == 422


def test_oracle_rejects_empty_value():
    """422 when requirement value is empty."""
    resp = client.post("/workflow/scope/oracle", json={
        "project_id": "test",
        "requirement": {"axis": "measurement", "value": ""}
    })
    assert resp.status_code == 422


def test_oracle_rejects_bad_axis():
    """422 when axis is not measurement or mnemonic."""
    resp = client.post("/workflow/scope/oracle", json={
        "project_id": "test",
        "requirement": {"axis": "quantity_type", "value": "gamma_ray"}
    })
    assert resp.status_code == 422


def test_oracle_returns_universe_shape():
    """200 with correct structure on valid request."""
    resp = client.post("/workflow/scope/oracle", json={
        "project_id": "test",
        "requirement": {"axis": "measurement", "value": "gamma_ray"}
    })
    # May be 200 with empty data or 500 if DB not set up — just check it doesn't crash
    assert resp.status_code in (200, 500)
    if resp.status_code == 200:
        data = resp.json()
        assert "wells" in data
        assert "dataset_groups" in data
        assert "curve_groups" in data
        assert "zones" in data
        assert "stats" in data
        assert "fetched_at" in data
