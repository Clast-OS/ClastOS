"""Unit tests for agent/adapters.py — provider request/response translation.

All tests are pure-function, no DB, no HTTP.  They verify:
  • URL construction per provider kind
  • build_request message / tool schema translation
  • parse_response normalization to OpenAI message shape
  • Edge-cases: alternating-turn merging, empty content, JSON arg encoding
"""
from __future__ import annotations

import json

import pytest

from agent.adapters import (
    _chat_url,
    _messages_to_anthropic,
    _messages_to_google,
    _normalize_for_openai,
    _openai_tools_to_anthropic,
    _openai_tools_to_google,
    _parse_anthropic,
    _parse_google,
    build_request,
    parse_response,
)


# ── Fixture helpers ───────────────────────────────────────────────────────────

def _profile(kind: str, model: str = "test-model", base_url: str | None = None) -> dict:
    defaults = {
        "anthropic": "https://api.anthropic.com/v1",
        "google_ai_studio": "https://generativelanguage.googleapis.com/v1beta",
        "ollama": "http://localhost:11434",
        "openai_compatible": "https://api.openai.com/v1",
    }
    return {
        "provider_kind": kind,
        "model": model,
        "base_url": base_url or defaults.get(kind, "https://api.example.com/v1"),
        "api_key": "test-key-abc",
    }


SIMPLE_TOOL = {
    "type": "function",
    "function": {
        "name": "list_wells",
        "description": "List all wells in the project",
        "parameters": {
            "type": "object",
            "properties": {},
            "required": [],
        },
    },
}

TOOL_WITH_PARAMS = {
    "type": "function",
    "function": {
        "name": "read_curve_data",
        "description": "Read curve samples",
        "parameters": {
            "type": "object",
            "properties": {
                "curve_id": {"type": "string"},
                "start_md": {"type": "number"},
            },
            "required": ["curve_id"],
        },
    },
}


# ── _chat_url ─────────────────────────────────────────────────────────────────

class TestChatUrl:
    def test_anthropic(self):
        p = _profile("anthropic")
        assert _chat_url(p) == "https://api.anthropic.com/v1/messages"

    def test_anthropic_trailing_slash_stripped(self):
        p = _profile("anthropic", base_url="https://api.anthropic.com/v1/")
        assert _chat_url(p) == "https://api.anthropic.com/v1/messages"

    def test_google_ai_studio(self):
        p = _profile("google_ai_studio", model="gemini-1.5-pro")
        url = _chat_url(p)
        assert "gemini-1.5-pro:generateContent" in url
        assert "generativelanguage.googleapis.com" in url

    def test_google_alias(self):
        """'google' is accepted as an alias for google_ai_studio."""
        p = _profile("google_ai_studio", model="gemini-1.5-flash")
        p["provider_kind"] = "google"
        url = _chat_url(p)
        assert "gemini-1.5-flash:generateContent" in url

    def test_ollama(self):
        p = _profile("ollama")
        assert _chat_url(p) == "http://localhost:11434/api/chat"

    def test_openai_compatible(self):
        p = _profile("openai_compatible")
        assert _chat_url(p) == "https://api.openai.com/v1/chat/completions"

    def test_unknown_kind_falls_through_to_openai(self):
        p = _profile("openai_compatible", base_url="https://my.custom.host/v1")
        p["provider_kind"] = "custom_xyz"
        assert _chat_url(p) == "https://my.custom.host/v1/chat/completions"


# ── _openai_tools_to_anthropic ────────────────────────────────────────────────

class TestOpenAIToolsToAnthropic:
    def test_name_description_preserved(self):
        result = _openai_tools_to_anthropic([SIMPLE_TOOL])
        assert len(result) == 1
        assert result[0]["name"] == "list_wells"
        assert result[0]["description"] == "List all wells in the project"

    def test_parameters_become_input_schema(self):
        result = _openai_tools_to_anthropic([TOOL_WITH_PARAMS])
        schema = result[0]["input_schema"]
        assert schema["type"] == "object"
        assert "curve_id" in schema["properties"]

    def test_multiple_tools(self):
        result = _openai_tools_to_anthropic([SIMPLE_TOOL, TOOL_WITH_PARAMS])
        assert len(result) == 2
        assert {r["name"] for r in result} == {"list_wells", "read_curve_data"}

    def test_missing_parameters_defaults_to_empty_object(self):
        bare_tool = {"type": "function", "function": {"name": "foo", "description": "bar"}}
        result = _openai_tools_to_anthropic([bare_tool])
        assert result[0]["input_schema"] == {"type": "object", "properties": {}}


# ── _openai_tools_to_google ───────────────────────────────────────────────────

class TestOpenAIToolsToGoogle:
    def test_wrapped_in_function_declarations(self):
        result = _openai_tools_to_google([SIMPLE_TOOL])
        assert len(result) == 1
        decls = result[0]["functionDeclarations"]
        assert len(decls) == 1
        assert decls[0]["name"] == "list_wells"

    def test_parameters_preserved(self):
        result = _openai_tools_to_google([TOOL_WITH_PARAMS])
        schema = result[0]["functionDeclarations"][0]["parameters"]
        assert "curve_id" in schema["properties"]

    def test_multiple_tools_in_single_declaration_block(self):
        result = _openai_tools_to_google([SIMPLE_TOOL, TOOL_WITH_PARAMS])
        assert len(result) == 1  # All in one block
        assert len(result[0]["functionDeclarations"]) == 2


# ── _messages_to_anthropic ────────────────────────────────────────────────────

class TestMessagesToAnthropic:
    def test_system_messages_dropped(self):
        msgs = [
            {"role": "system", "content": "You are an assistant."},
            {"role": "user", "content": "Hello"},
        ]
        result = _messages_to_anthropic(msgs)
        assert all(m["role"] != "system" for m in result)
        assert result[0]["role"] == "user"

    def test_user_message_preserved(self):
        msgs = [{"role": "user", "content": "List wells"}]
        result = _messages_to_anthropic(msgs)
        assert result == [{"role": "user", "content": "List wells"}]

    def test_assistant_text_message(self):
        msgs = [{"role": "assistant", "content": "Here are the wells."}]
        result = _messages_to_anthropic(msgs)
        assert result[0]["role"] == "assistant"
        assert result[0]["content"][0] == {"type": "text", "text": "Here are the wells."}

    def test_assistant_with_tool_call(self):
        msgs = [{
            "role": "assistant",
            "content": "",
            "tool_calls": [{
                "id": "tc1",
                "type": "function",
                "function": {"name": "list_wells", "arguments": "{}"},
            }],
        }]
        result = _messages_to_anthropic(msgs)
        block = result[0]["content"][0]
        assert block["type"] == "tool_use"
        assert block["id"] == "tc1"
        assert block["name"] == "list_wells"
        assert block["input"] == {}

    def test_assistant_tool_call_args_as_dict(self):
        """Arguments supplied as dict (not JSON string) should be preserved."""
        msgs = [{
            "role": "assistant",
            "content": "",
            "tool_calls": [{
                "id": "tc2",
                "type": "function",
                "function": {"name": "read_curve_data", "arguments": {"curve_id": "abc"}},
            }],
        }]
        result = _messages_to_anthropic(msgs)
        block = result[0]["content"][0]
        assert block["input"] == {"curve_id": "abc"}

    def test_tool_result_becomes_user_content(self):
        msgs = [{
            "role": "tool",
            "tool_call_id": "tc1",
            "content": '{"wells": []}',
        }]
        result = _messages_to_anthropic(msgs)
        assert result[0]["role"] == "user"
        block = result[0]["content"][0]
        assert block["type"] == "tool_result"
        assert block["tool_use_id"] == "tc1"
        assert block["content"] == '{"wells": []}'

    def test_alternating_turn_merging_same_user(self):
        """Two consecutive user messages must be merged into one."""
        msgs = [
            {"role": "user", "content": "Hello"},
            {"role": "user", "content": "World"},
        ]
        result = _messages_to_anthropic(msgs)
        assert len(result) == 1
        assert result[0]["role"] == "user"

    def test_alternating_turn_merging_same_assistant(self):
        msgs = [
            {"role": "assistant", "content": "First"},
            {"role": "assistant", "content": "Second"},
        ]
        result = _messages_to_anthropic(msgs)
        assert len(result) == 1
        assert result[0]["role"] == "assistant"

    def test_properly_alternating_not_merged(self):
        msgs = [
            {"role": "user", "content": "Hi"},
            {"role": "assistant", "content": "Hello"},
            {"role": "user", "content": "Bye"},
        ]
        result = _messages_to_anthropic(msgs)
        assert len(result) == 3

    def test_full_tool_call_round_trip(self):
        """assistant tool_call → tool result → must produce valid alternating sequence."""
        msgs = [
            {"role": "user", "content": "List my wells"},
            {
                "role": "assistant",
                "content": "",
                "tool_calls": [{"id": "x1", "type": "function",
                                "function": {"name": "list_wells", "arguments": "{}"}}],
            },
            {"role": "tool", "tool_call_id": "x1", "content": '{"wells": [{"well_id": "w1"}]}'},
        ]
        result = _messages_to_anthropic(msgs)
        roles = [m["role"] for m in result]
        # Must alternate: user, assistant, user (tool result is user in Anthropic)
        assert roles == ["user", "assistant", "user"]


# ── _messages_to_google ───────────────────────────────────────────────────────

class TestMessagesToGoogle:
    def test_system_messages_excluded_from_contents(self):
        msgs = [
            {"role": "system", "content": "Be helpful"},
            {"role": "user", "content": "Hi"},
        ]
        contents, sys_inst = _messages_to_google(msgs, "Be helpful")
        assert all(p.get("role") != "system" for p in contents)

    def test_system_instruction_returned(self):
        _, sys_inst = _messages_to_google([], "You are ClastOS.")
        assert sys_inst == "You are ClastOS."

    def test_user_message(self):
        msgs = [{"role": "user", "content": "Hello"}]
        contents, _ = _messages_to_google(msgs, "")
        assert contents[0]["role"] == "user"
        assert contents[0]["parts"][0]["text"] == "Hello"

    def test_assistant_becomes_model(self):
        msgs = [{"role": "assistant", "content": "I can help."}]
        contents, _ = _messages_to_google(msgs, "")
        assert contents[0]["role"] == "model"

    def test_assistant_with_tool_call(self):
        msgs = [{
            "role": "assistant",
            "content": "",
            "tool_calls": [{
                "id": "g1",
                "type": "function",
                "function": {"name": "list_wells", "arguments": "{}"},
            }],
        }]
        contents, _ = _messages_to_google(msgs, "")
        fc = contents[0]["parts"][0]["functionCall"]
        assert fc["name"] == "list_wells"
        assert fc["args"] == {}

    def test_tool_result_becomes_function_response(self):
        msgs = [{
            "role": "tool",
            "name": "list_wells",
            "content": '{"wells": []}',
        }]
        contents, _ = _messages_to_google(msgs, "")
        fr = contents[0]["parts"][0]["functionResponse"]
        assert fr["name"] == "list_wells"
        assert fr["response"] == {"wells": []}

    def test_tool_result_invalid_json_wrapped(self):
        msgs = [{"role": "tool", "name": "foo", "content": "not-json"}]
        contents, _ = _messages_to_google(msgs, "")
        fr = contents[0]["parts"][0]["functionResponse"]
        assert fr["response"] == {"content": "not-json"}


# ── _normalize_for_openai ─────────────────────────────────────────────────────

class TestNormalizeForOpenAI:
    def test_passthrough_for_user_message(self):
        msg = {"role": "user", "content": "Hi"}
        assert _normalize_for_openai(msg) == msg

    def test_tool_call_args_dict_stringified(self):
        msg = {
            "role": "assistant",
            "content": "",
            "tool_calls": [{
                "id": "t1",
                "type": "function",
                "function": {"name": "foo", "arguments": {"x": 1}},
            }],
        }
        result = _normalize_for_openai(msg)
        assert isinstance(result["tool_calls"][0]["function"]["arguments"], str)
        assert json.loads(result["tool_calls"][0]["function"]["arguments"]) == {"x": 1}

    def test_tool_call_args_string_unchanged(self):
        msg = {
            "role": "assistant",
            "content": "",
            "tool_calls": [{
                "id": "t2",
                "type": "function",
                "function": {"name": "bar", "arguments": '{"y": 2}'},
            }],
        }
        result = _normalize_for_openai(msg)
        assert result["tool_calls"][0]["function"]["arguments"] == '{"y": 2}'


# ── _parse_anthropic ──────────────────────────────────────────────────────────

class TestParseAnthropic:
    def test_text_only(self):
        data = {"content": [{"type": "text", "text": "Here are your wells."}]}
        msg = _parse_anthropic(data)
        assert msg["role"] == "assistant"
        assert msg["content"] == "Here are your wells."
        assert "tool_calls" not in msg

    def test_tool_use_block(self):
        data = {
            "content": [{
                "type": "tool_use",
                "id": "tu1",
                "name": "list_wells",
                "input": {},
            }]
        }
        msg = _parse_anthropic(data)
        assert msg["tool_calls"][0]["id"] == "tu1"
        assert msg["tool_calls"][0]["function"]["name"] == "list_wells"
        assert json.loads(msg["tool_calls"][0]["function"]["arguments"]) == {}

    def test_mixed_text_and_tool_use(self):
        data = {
            "content": [
                {"type": "text", "text": "Let me check."},
                {"type": "tool_use", "id": "tu2", "name": "get_app_context", "input": {}},
            ]
        }
        msg = _parse_anthropic(data)
        assert "Let me check." in msg["content"]
        assert len(msg["tool_calls"]) == 1

    def test_tool_use_with_input_args(self):
        data = {
            "content": [{
                "type": "tool_use",
                "id": "tu3",
                "name": "read_curve_data",
                "input": {"curve_id": "abc123"},
            }]
        }
        msg = _parse_anthropic(data)
        args = json.loads(msg["tool_calls"][0]["function"]["arguments"])
        assert args == {"curve_id": "abc123"}

    def test_empty_content(self):
        msg = _parse_anthropic({"content": []})
        assert msg["role"] == "assistant"
        assert msg["content"] == ""
        assert "tool_calls" not in msg

    def test_multiple_text_blocks_joined(self):
        data = {
            "content": [
                {"type": "text", "text": "Line one."},
                {"type": "text", "text": "Line two."},
            ]
        }
        msg = _parse_anthropic(data)
        assert "Line one." in msg["content"]
        assert "Line two." in msg["content"]


# ── _parse_google ─────────────────────────────────────────────────────────────

class TestParseGoogle:
    def test_text_candidate(self):
        data = {
            "candidates": [{
                "content": {"parts": [{"text": "Found 3 wells."}]}
            }]
        }
        msg = _parse_google(data)
        assert msg["role"] == "assistant"
        assert "Found 3 wells." in msg["content"]

    def test_function_call_candidate(self):
        data = {
            "candidates": [{
                "content": {"parts": [{
                    "functionCall": {"name": "list_wells", "args": {}}
                }]}
            }]
        }
        msg = _parse_google(data)
        tc = msg["tool_calls"][0]
        assert tc["function"]["name"] == "list_wells"
        assert "google-list_wells" in tc["id"]

    def test_function_call_with_args(self):
        data = {
            "candidates": [{
                "content": {"parts": [{
                    "functionCall": {"name": "read_curve_data", "args": {"curve_id": "c1"}}
                }]}
            }]
        }
        msg = _parse_google(data)
        args = json.loads(msg["tool_calls"][0]["function"]["arguments"])
        assert args == {"curve_id": "c1"}

    def test_empty_candidates(self):
        msg = _parse_google({"candidates": []})
        assert msg == {"role": "assistant", "content": ""}

    def test_mixed_text_and_function_call(self):
        data = {
            "candidates": [{
                "content": {"parts": [
                    {"text": "Calling tool."},
                    {"functionCall": {"name": "list_wells", "args": {}}},
                ]}
            }]
        }
        msg = _parse_google(data)
        assert "Calling tool." in msg["content"]
        assert len(msg["tool_calls"]) == 1


# ── build_request ─────────────────────────────────────────────────────────────

class TestBuildRequest:
    SYSTEM = "You are ClastOS agent."
    MSGS = [{"role": "user", "content": "List wells"}]
    TOOLS = [SIMPLE_TOOL]

    def test_anthropic_url_and_model(self):
        p = _profile("anthropic", model="claude-3-5-sonnet-20241022")
        url, body = build_request(p, self.MSGS, self.TOOLS, self.SYSTEM)
        assert url.endswith("/messages")
        assert body["model"] == "claude-3-5-sonnet-20241022"

    def test_anthropic_system_at_top_level(self):
        p = _profile("anthropic")
        _, body = build_request(p, self.MSGS, self.TOOLS, self.SYSTEM)
        assert body["system"] == self.SYSTEM
        # system must NOT appear in messages array
        for m in body["messages"]:
            assert m.get("role") != "system"

    def test_anthropic_tools_use_input_schema(self):
        p = _profile("anthropic")
        _, body = build_request(p, self.MSGS, self.TOOLS, self.SYSTEM)
        assert "tools" in body
        assert "input_schema" in body["tools"][0]
        assert "parameters" not in body["tools"][0]

    def test_anthropic_no_tools_omits_key(self):
        p = _profile("anthropic")
        _, body = build_request(p, self.MSGS, None, self.SYSTEM)
        assert "tools" not in body

    def test_anthropic_max_tokens_present(self):
        p = _profile("anthropic")
        _, body = build_request(p, self.MSGS, None, self.SYSTEM)
        assert body.get("max_tokens") == 4096

    def test_google_url_contains_model_and_generate_content(self):
        p = _profile("google_ai_studio", model="gemini-1.5-flash")
        url, body = build_request(p, self.MSGS, self.TOOLS, self.SYSTEM)
        assert "gemini-1.5-flash:generateContent" in url
        assert "generativelanguage.googleapis.com" in url

    def test_google_system_instruction(self):
        p = _profile("google_ai_studio")
        _, body = build_request(p, self.MSGS, None, self.SYSTEM)
        assert body["systemInstruction"]["parts"][0]["text"] == self.SYSTEM

    def test_google_tools_use_function_declarations(self):
        p = _profile("google_ai_studio")
        _, body = build_request(p, self.MSGS, self.TOOLS, self.SYSTEM)
        assert "functionDeclarations" in body["tools"][0]

    def test_google_no_tools_omits_key(self):
        p = _profile("google_ai_studio")
        _, body = build_request(p, self.MSGS, None, self.SYSTEM)
        assert "tools" not in body

    def test_ollama_url_is_api_chat(self):
        p = _profile("ollama", model="llama3")
        url, body = build_request(p, self.MSGS, None, self.SYSTEM)
        assert url.endswith("/api/chat")
        assert body["model"] == "llama3"

    def test_ollama_injects_system_as_first_message(self):
        p = _profile("ollama")
        _, body = build_request(p, self.MSGS, None, self.SYSTEM)
        assert body["messages"][0]["role"] == "system"
        assert body["messages"][0]["content"] == self.SYSTEM

    def test_ollama_stream_false(self):
        p = _profile("ollama")
        _, body = build_request(p, self.MSGS, None, self.SYSTEM)
        assert body["stream"] is False

    def test_openai_compatible_url_chat_completions(self):
        p = _profile("openai_compatible")
        url, _ = build_request(p, self.MSGS, self.TOOLS, self.SYSTEM)
        assert url.endswith("/chat/completions")

    def test_openai_compatible_tools_passed_through(self):
        p = _profile("openai_compatible")
        _, body = build_request(p, self.MSGS, self.TOOLS, self.SYSTEM)
        assert body["tools"] == self.TOOLS

    def test_openai_compatible_system_as_first_message(self):
        p = _profile("openai_compatible")
        _, body = build_request(p, self.MSGS, None, self.SYSTEM)
        assert body["messages"][0]["role"] == "system"
        assert body["messages"][0]["content"] == self.SYSTEM

    def test_openai_compatible_no_tools_omits_key(self):
        p = _profile("openai_compatible")
        _, body = build_request(p, self.MSGS, None, self.SYSTEM)
        assert "tools" not in body


# ── parse_response ────────────────────────────────────────────────────────────

class TestParseResponse:
    def test_anthropic_text(self):
        p = _profile("anthropic")
        data = {"content": [{"type": "text", "text": "Done."}]}
        msg = parse_response(p, data)
        assert msg["role"] == "assistant"
        assert "Done." in msg["content"]

    def test_anthropic_tool_call(self):
        p = _profile("anthropic")
        data = {
            "content": [{
                "type": "tool_use", "id": "tc1", "name": "list_wells", "input": {}
            }]
        }
        msg = parse_response(p, data)
        assert msg["tool_calls"][0]["function"]["name"] == "list_wells"

    def test_google_text(self):
        p = _profile("google_ai_studio")
        data = {"candidates": [{"content": {"parts": [{"text": "3 wells found."}]}}]}
        msg = parse_response(p, data)
        assert "3 wells found." in msg["content"]

    def test_google_alias(self):
        p = _profile("google_ai_studio")
        p["provider_kind"] = "google"
        data = {"candidates": [{"content": {"parts": [{"text": "ok"}]}}]}
        msg = parse_response(p, data)
        assert msg["role"] == "assistant"

    def test_ollama(self):
        p = _profile("ollama")
        data = {"message": {"role": "assistant", "content": "Hello from Ollama"}}
        msg = parse_response(p, data)
        assert msg["content"] == "Hello from Ollama"

    def test_ollama_missing_message_returns_empty(self):
        p = _profile("ollama")
        msg = parse_response(p, {})
        assert msg == {}

    def test_openai_compatible(self):
        p = _profile("openai_compatible")
        data = {
            "choices": [{"message": {"role": "assistant", "content": "OpenAI response"}}]
        }
        msg = parse_response(p, data)
        assert msg["content"] == "OpenAI response"

    def test_openai_compatible_tool_call(self):
        p = _profile("openai_compatible")
        data = {
            "choices": [{
                "message": {
                    "role": "assistant",
                    "content": None,
                    "tool_calls": [{
                        "id": "tc1",
                        "type": "function",
                        "function": {"name": "list_wells", "arguments": "{}"},
                    }],
                }
            }]
        }
        msg = parse_response(p, data)
        assert msg["tool_calls"][0]["function"]["name"] == "list_wells"

    def test_openai_compatible_legacy_function_call(self):
        p = _profile("openai_compatible")
        data = {
            "choices": [{
                "message": {
                    "role": "assistant",
                    "content": None,
                    "function_call": {"name": "get_workflow_manifest", "arguments": "{}"},
                }
            }]
        }
        msg = parse_response(p, data)
        assert msg["tool_calls"][0]["function"]["name"] == "get_workflow_manifest"

    def test_openai_compatible_json_content_tool_call(self):
        p = _profile("openai_compatible")
        data = {
            "choices": [{
                "message": {
                    "role": "assistant",
                    "content": '{"tool":"get_workflow_manifest","params":{}}',
                }
            }]
        }
        msg = parse_response(p, data)
        assert msg["content"] == ""
        assert msg["tool_calls"][0]["function"]["name"] == "get_workflow_manifest"

    def test_ollama_json_content_tool_call(self):
        p = _profile("ollama")
        data = {
            "message": {
                "role": "assistant",
                "content": '{"tool":"get_workflow_manifest","params":{}}',
            }
        }
        msg = parse_response(p, data)
        assert msg["tool_calls"][0]["function"]["name"] == "get_workflow_manifest"

    def test_openai_compatible_xml_content_tool_call(self):
        p = _profile("openai_compatible")
        data = {
            "choices": [{
                "message": {
                    "role": "assistant",
                    "content": "<tool_call>\n<function=scope_oracle>\n</function>\n</tool_call>",
                }
            }]
        }
        msg = parse_response(p, data)
        assert msg["content"] == ""
        assert msg["tool_calls"][0]["function"]["name"] == "scope_oracle"
        assert json.loads(msg["tool_calls"][0]["function"]["arguments"]) == {}

    def test_ollama_xml_content_tool_call(self):
        p = _profile("ollama")
        data = {
            "message": {
                "role": "assistant",
                "content": "<tool_call>\n<function=scope_oracle>\n</function>\n</tool_call>",
            }
        }
        msg = parse_response(p, data)
        assert msg["tool_calls"][0]["function"]["name"] == "scope_oracle"
        assert json.loads(msg["tool_calls"][0]["function"]["arguments"]) == {}

    def test_openai_compatible_empty_choices_returns_empty(self):
        p = _profile("openai_compatible")
        msg = parse_response(p, {"choices": []})
        assert msg == {}
