"""Tests for agent model discovery routes."""
import os

import pytest

from fastapi.testclient import TestClient

from main import app

client = TestClient(app)


def test_agent_models_route_uses_provider_adapter(monkeypatch, tmp_path):
    os.environ["CLASTOS_AGENT_PROFILE_PATH"] = str(tmp_path / "agent_profiles.json")
    profile = client.post("/agent/profiles", json={"name": "Ollama", "provider_kind": "ollama", "base_url": "http://127.0.0.1:11434", "model": "qwen2.5"}).json()
    monkeypatch.setattr("api.agent.list_models", lambda _profile: [{"id": "qwen2.5", "name": "qwen2.5"}])
    res = client.get("/agent/models", params={"profile_id": profile["id"]})
    assert res.status_code == 200
    assert res.json()["models"][0]["id"] == "qwen2.5"


def test_agent_models_post_injects_api_key(monkeypatch, tmp_path):
    os.environ["CLASTOS_AGENT_PROFILE_PATH"] = str(tmp_path / "agent_profiles.json")
    profile = client.post("/agent/profiles", json={
        "name": "OpenAI", "provider_kind": "openai_compatible",
        "base_url": "https://api.openai.com/v1", "model": "gpt-4.1",
    }).json()
    seen = {}

    def fake_list_models(payload):
        seen.update(payload)
        return [{"id": "gpt-4.1", "name": "gpt-4.1"}]

    monkeypatch.setattr("api.agent.list_models", fake_list_models)
    res = client.post("/agent/models", json={"profile_id": profile["id"], "api_key": "secret"})
    assert res.status_code == 200
    assert res.json()["models"][0]["id"] == "gpt-4.1"
    assert seen["api_key"] == "secret"


def test_agent_models_route_translates_provider_failures(monkeypatch, tmp_path):
    os.environ["CLASTOS_AGENT_PROFILE_PATH"] = str(tmp_path / "agent_profiles.json")
    profile = client.post("/agent/profiles", json={
        "name": "llama.cpp", "provider_kind": "llama_cpp",
        "base_url": "http://127.0.0.1:8080/v1", "model": "bonsai-2-27b",
    }).json()

    def dead_server(_profile):
        raise RuntimeError("[Errno 61] Connection refused")

    monkeypatch.setattr("api.agent.list_models", dead_server)
    res = client.post("/agent/models", json={"profile_id": profile["id"]})
    assert res.status_code == 502
    assert "Could not reach the provider" in res.json()["detail"]
