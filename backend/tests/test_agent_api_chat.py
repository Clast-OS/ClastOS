"""Tests for agent chat and thread routes."""
import os
import time

from fastapi.testclient import TestClient

from main import app
from tests.workflow_fixtures import workflow_client  # noqa: F401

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
