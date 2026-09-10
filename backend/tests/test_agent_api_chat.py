"""Tests for agent chat and thread routes."""
import os
import threading
import time

from fastapi.testclient import TestClient

from main import app
from services.agent_context import agent_context_service
from tests.workflow_fixtures import workflow_client  # noqa: F401

client = TestClient(app)

PAYLOAD = {
    "snapshot_id": "snap-1",
    "created_at": "2026-05-18T00:00:00Z",
    "source": "send_atomic",
    "project_context": {"project_id": "project-1", "active_view": "wellCanvas"},
    "active_hierarchy": {"well_id": "well-1", "well_name": "CRAIGS", "selected_curve_id": "curve-1", "selected_curve_name": "GR"},
    "viewport_state": {
        "visible_curve_ids": ["curve-1", "curve-2"],
        "track_scales": {"inst-1": {"curve_id": "curve-1", "curve_name": "GR", "min": 0.0, "max": 150.0, "unit": "gAPI", "scale_type": "linear", "reversed": False}},
        "depth_range": {"top": 1000.0, "base": 1100.0, "unit": "ft"},
    },
    "selection_context": {
        "properties_type": "curve",
        "properties_target_id": "curve-1",
        "selected_depth_range": {"top": 1020.0, "base": 1040.0, "unit": "ft"},
    },
    "app_lifecycle": {"is_dirty": True, "pending_edits_exist": True},
}


def test_agent_chat_route_starts_thread_async(monkeypatch, tmp_path):
    """POST /agent/chat returns thread_id immediately; execution is async."""
    os.environ["CLASTOS_AGENT_PROFILE_PATH"] = str(tmp_path / "agent_profiles.json")
    profile = client.post("/agent/profiles", json={
        "name": "Test", "provider_kind": "openai_compatible",
        "base_url": "http://localhost:1/v1", "model": "demo",
    }).json()
    monkeypatch.setattr("api.agent.run_in_thread", lambda _profile, _tid, _msg: None)
    res = client.post("/agent/chat", json={"profile_id": profile["id"], "message": "hello"})
    assert res.status_code == 200
    data = res.json()
    assert "thread_id" in data
    assert data["status"] == "started"


def test_agent_chat_applies_snapshot_before_worker_dispatch(monkeypatch, tmp_path):
    os.environ["CLASTOS_AGENT_PROFILE_PATH"] = str(tmp_path / "agent_profiles.json")
    agent_context_service.reset()
    profile = client.post("/agent/profiles", json={
        "name": "Snapshot", "provider_kind": "openai_compatible",
        "base_url": "http://localhost:1/v1", "model": "demo",
    }).json()
    seen = {}
    ready = threading.Event()

    def fake_run_in_thread(_profile, _thread_id, _message):
        snapshot = agent_context_service.get()
        seen["curve"] = snapshot.active_hierarchy.selected_curve_name if snapshot else None
        seen["project"] = snapshot.project_context.project_id if snapshot else None
        ready.set()

    monkeypatch.setattr("api.agent.run_in_thread", fake_run_in_thread)
    res = client.post("/agent/chat", json={
        "profile_id": profile["id"],
        "message": "hello",
        "ui_snapshot": PAYLOAD,
    })
    assert res.status_code == 200
    assert ready.wait(1)
    snapshot = agent_context_service.get()
    assert snapshot is not None
    assert snapshot.active_hierarchy.selected_curve_name == "GR"
    assert app.state.agent_context is agent_context_service
    assert seen == {"curve": "GR", "project": "project-1"}


def test_agent_thread_events_returns_stream(monkeypatch, tmp_path):
    """GET /agent/threads/{id}/events returns SSE content type."""
    os.environ["CLASTOS_AGENT_PROFILE_PATH"] = str(tmp_path / "agent_profiles.json")
    profile = client.post("/agent/profiles", json={
        "name": "Test2", "provider_kind": "openai_compatible",
        "base_url": "http://localhost:1/v1", "model": "demo",
    }).json()
    monkeypatch.setattr("api.agent.run_in_thread", lambda _profile, _tid, _msg: None)
    chat = client.post("/agent/chat", json={"profile_id": profile["id"], "message": "hi"})
    thread_id = chat.json()["thread_id"]
    from agent.runtime_store import thread_store
    thread_store.set_done(thread_id)
    res = client.get(f"/agent/threads/{thread_id}/events")
    assert res.status_code == 200
    assert "text/event-stream" in res.headers["content-type"]


def test_agent_chat_slash_applies_snapshot_before_dispatch(workflow_client, tmp_path, monkeypatch):
    profile_dir = tmp_path / "profiles"
    profile_dir.mkdir()
    monkeypatch.setenv("CLASTOS_AGENT_PROFILE_PATH", str(profile_dir / "profiles.json"))
    agent_context_service.reset()
    profile = workflow_client.post("/agent/profiles", json={
        "name": "SlashSnapshot", "provider_kind": "openai_compatible",
        "base_url": "http://localhost:1/v1", "model": "demo",
    }).json()
    seen = {}
    ready = threading.Event()

    def fake_run_slash_in_thread(_profile_id, _thread_id, _message):
        snapshot = agent_context_service.get()
        seen["curve"] = snapshot.active_hierarchy.selected_curve_name if snapshot else None
        seen["project"] = snapshot.project_context.project_id if snapshot else None
        ready.set()

    monkeypatch.setattr("api.agent.run_slash_in_thread", fake_run_slash_in_thread)
    res = workflow_client.post("/agent/chat", json={
        "profile_id": profile["id"],
        "message": "/wells",
        "ui_snapshot": PAYLOAD,
    })
    assert res.status_code == 200
    assert ready.wait(1)
    snapshot = agent_context_service.get()
    assert snapshot is not None
    assert snapshot.active_hierarchy.selected_curve_name == "GR"
    assert app.state.agent_context is agent_context_service
    assert seen == {"curve": "GR", "project": "project-1"}


def test_agent_chat_with_slash_emits_correct_events(workflow_client, tmp_path, monkeypatch):
    """POST /agent/chat with slash emits user→tool→assistant→done events."""
    profile_dir = tmp_path / "profiles"
    profile_dir.mkdir()
    monkeypatch.setenv("CLASTOS_AGENT_PROFILE_PATH", str(profile_dir / "profiles.json"))

    profile = workflow_client.post("/agent/profiles", json={
        "name": "SlashTest", "provider_kind": "openai_compatible",
        "base_url": "http://localhost:1/v1", "model": "demo",
    }).json()

    res = workflow_client.post("/agent/chat", json={
        "profile_id": profile["id"],
        "message": "/wells",
    })
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "started"
    thread_id = data["thread_id"]

    for _ in range(40):
        thread = workflow_client.get(f"/agent/threads/{thread_id}").json()
        events = thread.get("events", [])
        kinds = [e["kind"] for e in events]
        if "done" in kinds:
            assert kinds == ["user", "tool", "assistant", "done"]
            tool = [e for e in events if e["kind"] == "tool"][0]
            assert tool["payload"]["name"] == "list_wells"
            assert tool["payload"]["status"] == "completed"
            msgs = [m["content"] for m in thread["messages"] if m["role"] == "assistant"]
            assert len(msgs) == 1
            assert "A-1" in msgs[0]
            assert thread.get("title", "")
            return
        time.sleep(0.05)
    raise AssertionError(f"Thread {thread_id} not done; events: {kinds}")
