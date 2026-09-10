from __future__ import annotations

from contextlib import contextmanager

import duckdb
import pytest
from fastapi import HTTPException

from api import histogram as histogram_api
from api import route_helpers


def test_histogram_route_uses_locked_connection(monkeypatch):
    conn = duckdb.connect(":memory:")
    calls: list[str] = []

    @contextmanager
    def fake_lock():
        calls.append("enter")
        yield conn
        calls.append("exit")

    monkeypatch.setattr(route_helpers, "get_active_project", lambda: {"project_id": "project-1", "project_path": "/tmp/project-1"})
    monkeypatch.setattr(histogram_api.get_db, "locked_connection", fake_lock)
    monkeypatch.setattr(histogram_api.get_db, "get_connection", lambda: conn)
    monkeypatch.setattr(histogram_api, "get_histogram_data", lambda *args, **_kwargs: {"ok": args[0] is conn})

    payload = histogram_api.histogram_data(
        well_ids="well-1",
        curve="NPHI",
        dataset_ids=None,
        filters=None,
        depth_from=None,
        depth_to=None,
        zone_dataset_name=None,
        zone_names=None,
        bins=50,
        x_min=None,
        x_max=None,
        x_log=False,
        group_mode="well",
        normalize="count",
    )

    assert payload == {"ok": True}
    assert calls == ["enter", "exit"]


def test_histogram_route_requires_open_project(monkeypatch):
    monkeypatch.setattr(route_helpers, "get_active_project", lambda: {"project_id": None, "project_path": None})

    with pytest.raises(HTTPException) as exc_info:
        histogram_api.histogram_data(well_ids="well-1", curve="NPHI")

    assert exc_info.value.status_code == 400
    assert exc_info.value.detail == "No project is open."
