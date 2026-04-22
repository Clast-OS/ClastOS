from agent.http_json import _error_message
from agent.error_text import provider_error_text
from agent.http_json import AgentHttpError
from agent.langgraph_runtime import _call_model, _execute_tools
from agent.model_ops import connect_profile, list_models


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
    result = connect_profile({
        "provider_kind": "openrouter",
        "base_url": "https://openrouter.ai/api/v1",
        "api_key": "secret",
        "model": "model-a",
    })
    assert result["status"] == "connected"
    assert result["selected_model_supports_tools"] is False
    assert "without tool use" in result["message"]


def test_call_model_retries_without_tools_on_bad_request(monkeypatch):
    calls = []

    def fake_build_request(_profile, _messages, tools, _system_prompt):
        return "http://example.test", {"tools_enabled": bool(tools)}

    def fake_request_json(_method, _url, body, _headers):
        calls.append(body["tools_enabled"])
        if body["tools_enabled"]:
            raise AgentHttpError(400, "Provider returned error")
        return {"choices": [{"message": {"role": "assistant", "content": "hello"}}]}

    monkeypatch.setattr("agent.adapters.build_request", fake_build_request)
    monkeypatch.setattr("agent.adapters.parse_response", lambda _profile, data: data["choices"][0]["message"])
    monkeypatch.setattr("agent.langgraph_runtime.request_json", fake_request_json)
    monkeypatch.setattr("agent.langgraph_runtime.upsert_profile", lambda _payload, _profile_id: None)
    result = _call_model({"messages": [{"role": "user", "content": "hi"}], "profile": {"id": "p1", "provider_kind": "openrouter", "base_url": "https://openrouter.ai/api/v1", "api_key": "secret", "supports_tools": True}})
    assert calls == [True, False]
    assert result["messages"][-1]["content"] == "hello"


def test_execute_tools_runs_operator_without_approval_pause(monkeypatch):
    captured = {}

    def fake_execute_tool(name, args):
        captured["name"] = name
        captured["args"] = args
        return {"status": "done"}

    monkeypatch.setattr("agent.langgraph_runtime.execute_tool", fake_execute_tool)
    state = {
        "profile": {},
        "messages": [
            {
                "role": "assistant",
                "content": "",
                "tool_calls": [{
                    "id": "tc-vsh",
                    "type": "function",
                    "function": {
                        "name": "calculate_vshale",
                        "arguments": '{"gr_min":10,"gr_max":100,"well_names_or_ids":["all"]}',
                    },
                }],
            },
        ],
    }

    _execute_tools(state)

    assert captured["name"] == "calculate_vshale"
    assert captured["args"]["well_names_or_ids"] == ["all"]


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
