from agent.http_json import _error_message
from agent.error_text import provider_error_text
from agent.http_json import AgentHttpError
from agent.model_ops import connect_profile, list_models

import pytest


def test_connect_profile_requires_api_key_for_openrouter():
    result = connect_profile({"provider_kind": "openrouter", "base_url": "https://openrouter.ai/api/v1"})
    assert result["status"] == "error"
    assert "API key required" in result["message"]


def test_provider_error_text_explains_rate_limits():
    message = provider_error_text(AgentHttpError(429, "Too Many Requests"))
    assert "rate limiting" in message
    assert "try again" in message


def test_provider_error_text_explains_bad_requests():
    message = provider_error_text(AgentHttpError(400, "Bad Request"))
    assert "valid saved model" in message


def test_error_message_includes_provider_metadata():
    raw = '{"error":{"message":"Provider returned error","metadata":{"raw":"Tool use not supported by upstream provider"}}}'
    assert "Tool use not supported" in _error_message(raw, "Bad Request")


def test_connect_profile_returns_friendly_rate_limit_message(monkeypatch):
    def fail(_profile):
        raise AgentHttpError(429, "Rate limit exceeded for this model")

    monkeypatch.setattr("agent.model_ops.list_models", fail)
    result = connect_profile({"provider_kind": "openrouter", "base_url": "https://openrouter.ai/api/v1", "api_key": "secret"})
    assert result["status"] == "error"
    assert "rate limiting" in result["message"]
    assert "Rate limit exceeded" in result["raw"]


def test_connect_profile_marks_selected_model_without_tools(monkeypatch):
    monkeypatch.setattr("agent.model_ops.list_models", lambda _profile: [
        {"id": "model-a", "name": "Model A", "supports_tools": False},
        {"id": "model-b", "name": "Model B", "supports_tools": True},
    ])
    called = {"probe": False}
    monkeypatch.setattr("agent.model_ops._probe_model", lambda _profile, _models: called.__setitem__("probe", True))
    result = connect_profile({
        "provider_kind": "openrouter",
        "base_url": "https://openrouter.ai/api/v1",
        "api_key": "secret",
        "model": "model-a",
    })
    assert result["status"] == "connected"
    assert result["selected_model_supports_tools"] is False
    assert "without tool use" in result["message"]
    assert called["probe"] is False


def test_connect_profile_probes_tool_capable_model(monkeypatch):
    monkeypatch.setattr("agent.model_ops.list_models", lambda _profile: [
        {"id": "model-a", "name": "Model A", "supports_tools": True},
    ])
    called = {"probe": False}
    monkeypatch.setattr("agent.model_ops._probe_model", lambda _profile, _models: called.__setitem__("probe", True))
    result = connect_profile({
        "provider_kind": "openrouter",
        "base_url": "https://openrouter.ai/api/v1",
        "api_key": "secret",
        "model": "model-a",
    })
    assert result["status"] == "connected"
    assert called["probe"] is True


def test_list_models_returns_qwen_fallbacks_when_models_endpoint_fails(monkeypatch):
    def fail(_method, _url, _body, _headers):
        raise RuntimeError("not supported")

    monkeypatch.setattr("agent.model_ops.request_json", fail)
    models = list_models({
        "provider_kind": "qwen_model_studio",
        "base_url": "https://dashscope-intl.aliyuncs.com/compatible-mode/v1",
        "api_key": "secret",
    })
    assert models[0]["id"] == "qwen-plus"
    assert any(model["id"] == "qwen3-coder-plus" for model in models)


def test_list_models_marks_llama_cpp_models_tool_capable(monkeypatch):
    def fake_request(_method, _url, _body, _headers):
        return {"data": [{"id": "bonsai-2-27b", "object": "model", "owned_by": "llama_cpp"}]}

    monkeypatch.setattr("agent.model_ops.request_json", fake_request)
    models = list_models({"provider_kind": "llama_cpp", "base_url": "http://127.0.0.1:8080/v1"})
    assert models[0]["id"] == "bonsai-2-27b"
    assert models[0]["supports_tools"] is True


def test_connect_profile_connects_llama_cpp_without_api_key(monkeypatch):
    monkeypatch.setattr("agent.model_ops.list_models", lambda _profile: [
        {"id": "bonsai-2-27b", "name": "bonsai-2-27b", "supports_tools": True},
    ])
    monkeypatch.setattr("agent.model_ops._probe_model", lambda _profile, _models: None)
    result = connect_profile({"provider_kind": "llama_cpp", "base_url": "http://127.0.0.1:8080/v1", "model": "bonsai-2-27b"})
    assert result["status"] == "connected"
    assert result["selected_model_supports_tools"] is True


def test_list_models_llama_cpp_server_down_raises_friendly_error(monkeypatch):
    def refused(_method, _url, _body, _headers):
        raise RuntimeError("[Errno 61] Connection refused")

    monkeypatch.setattr("agent.model_ops.request_json", refused)
    with pytest.raises(RuntimeError, match="Could not reach the llama.cpp server"):
        list_models({"provider_kind": "llama_cpp", "base_url": "http://127.0.0.1:8080/v1"})


def test_list_models_llama_cpp_reraises_non_network_errors(monkeypatch):
    def server_error(_method, _url, _body, _headers):
        raise AgentHttpError(500, "boom")

    monkeypatch.setattr("agent.model_ops.request_json", server_error)
    with pytest.raises(AgentHttpError):
        list_models({"provider_kind": "llama_cpp", "base_url": "http://127.0.0.1:8080/v1"})
