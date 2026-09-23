"""Tests for agent profile CRUD routes."""
import os

from fastapi.testclient import TestClient

from main import app

client = TestClient(app)


def test_agent_providers_include_openrouter():
    res = client.get("/agent/providers")
    assert res.status_code == 200
    kinds = [item["kind"] for item in res.json()["providers"]]
    assert "openrouter" in kinds


def test_agent_providers_include_llama_cpp():
    res = client.get("/agent/providers")
    assert res.status_code == 200
    kinds = [item["kind"] for item in res.json()["providers"]]
    assert "llama_cpp" in kinds
    meta = next(item for item in res.json()["providers"] if item["kind"] == "llama_cpp")
    assert meta["requires_api_key"] is False
    assert meta["base_url"] == "http://127.0.0.1:8080/v1"


def test_agent_profile_crud_hides_api_key(tmp_path):
    os.environ["CLASTOS_AGENT_PROFILE_PATH"] = str(tmp_path / "agent_profiles.json")
    body = {
        "name": "OpenRouter",
        "provider_kind": "openrouter",
        "base_url": "https://openrouter.ai/api/v1",
        "model": "openai/gpt-4.1",
        "api_key": "secret",
    }
    created = client.post("/agent/profiles", json=body)
    assert created.status_code == 200
    assert "api_key" not in created.json()
    assert created.json()["has_secret"] is True
    listed = client.get("/agent/profiles")
    assert listed.status_code == 200
    assert listed.json()["profiles"][0]["name"] == "OpenRouter"


def test_agent_profile_patch_merges_existing_fields(tmp_path):
    os.environ["CLASTOS_AGENT_PROFILE_PATH"] = str(tmp_path / "agent_profiles.json")
    profile = client.post("/agent/profiles", json={"name": "OpenRouter", "provider_kind": "openrouter", "base_url": "https://openrouter.ai/api/v1", "model": "openai/gpt-4.1"}).json()
    updated = client.patch(f'/agent/profiles/{profile["id"]}', json={"is_default": True})
    assert updated.status_code == 200
    assert updated.json()["provider_kind"] == "openrouter"
    assert updated.json()["model"] == "openai/gpt-4.1"
    listed = client.get("/agent/profiles")
    assert listed.json()["profiles"][0]["is_default"] is True
