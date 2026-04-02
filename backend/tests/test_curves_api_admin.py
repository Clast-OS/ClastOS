"""Tests for admin endpoints: /admin/pwls-status, /admin/pwls-sync."""
from datetime import datetime

import pytest

from database.connection import get_db


def test_get_admin_pwls_status(curves_client):
    conn = get_db.get_connection()
    conn.execute(
        "INSERT INTO pwls_properties (property_id, property_name, quantity_type, base_unit, description, last_synced) VALUES ('gamma_ray_test', 'Gamma Ray Test', 'gamma_ray', 'GAPI', 'test', ?)",
        [datetime(2026, 3, 7, 10, 32, 0)],
    )
    response = curves_client.get("/admin/pwls-status")
    assert response.status_code == 200
    data = response.json()
    assert data["properties_count"] >= 1
    assert data["aliases_count"] >= 1
    assert data["display_defaults_count"] >= 1
    assert data["last_synced"] is not None


def test_post_admin_pwls_sync(curves_client, monkeypatch):
    from services import curve_service as curve_service_module

    def fake_sync_pwls_properties(conn):
        conn.execute(
            "INSERT OR REPLACE INTO pwls_properties (property_id, property_name, quantity_type, base_unit, description, last_synced) VALUES ('pwls_sync_test', 'PWLS Sync Test', 'gamma_ray', 'GAPI', 'test', ?)",
            [datetime(2026, 3, 7, 10, 32, 0)],
        )
        return {"synced": 1, "failed": False, "error": None}

    monkeypatch.setattr(curve_service_module, "sync_pwls_properties", fake_sync_pwls_properties)
    response = curves_client.post("/admin/pwls-sync")
    assert response.status_code == 200
    data = response.json()
    assert data["synced"] == 1
    assert data["failed"] is False
    assert data["error"] is None
    assert data["properties_count"] >= 1
    assert data["last_synced"] is not None
