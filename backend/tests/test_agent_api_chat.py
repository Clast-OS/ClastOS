"""Tests for agent chat and thread routes."""
import os

from fastapi.testclient import TestClient

from main import app

client = TestClient(app)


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
