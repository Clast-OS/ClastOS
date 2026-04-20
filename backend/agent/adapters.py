"""Provider-specific request/response adapters.

Every adapter exposes the same contract:
  build_request(profile, messages, tools, system_prompt) -> (url, body)
  parse_response(profile, data) -> OpenAI-style message dict

Internally the graph always works with the OpenAI message shape
(role/content/tool_calls). Adapters translate in and out.
"""
from __future__ import annotations

import json
from typing import Any


# ── URL helpers ──────────────────────────────────────────────────────────────

def _chat_url(profile: dict) -> str:
    kind = profile.get("provider_kind", "openai_compatible")
    base = profile["base_url"].rstrip("/")
    if kind == "ollama":
        return f"{base}/api/chat"
    if kind == "anthropic":
        return f"{base}/messages"
    if kind in ("google", "google_ai_studio"):
        model = profile.get("model", "gemini-1.5-flash")
        return f"{base}/models/{model}:generateContent"
    return f"{base}/chat/completions"


# ── Tool schema translation ──────────────────────────────────────────────────

def _openai_tools_to_anthropic(tools: list[dict]) -> list[dict]:
    out = []
    for t in tools:
        fn = t.get("function", {})
        out.append({
            "name": fn["name"],
            "description": fn.get("description", ""),
            "input_schema": fn.get("parameters", {"type": "object", "properties": {}}),
        })
    return out


def _openai_tools_to_google(tools: list[dict]) -> list[dict]:
    """Convert OpenAI tool schemas to Google function declarations."""
    declarations = []
    for t in tools:
        fn = t.get("function", {})
        declarations.append({
            "name": fn["name"],
            "description": fn.get("description", ""),
            "parameters": fn.get("parameters", {"type": "object", "properties": {}}),
        })
    return [{"functionDeclarations": declarations}]


# ── Message format translation ───────────────────────────────────────────────

def _messages_to_anthropic(messages: list[dict]) -> list[dict]:
    """Convert OpenAI-style message list to Anthropic messages format.

    - system messages are extracted (caller passes them via system= param)
    - tool call messages become assistant blocks
    - tool result messages become user content blocks
    """
    out = []
    for msg in messages:
        role = msg.get("role")
        if role == "system":
            continue  # handled separately as system=
        if role == "assistant":
            content: list[Any] = []
            text = msg.get("content") or ""
            if text:
                content.append({"type": "text", "text": text})
            for tc in msg.get("tool_calls") or []:
                fn = tc.get("function", {})
                args = fn.get("arguments") or {}
                if isinstance(args, str):
                    try:
                        args = json.loads(args)
                    except Exception:
                        args = {}
                content.append({
                    "type": "tool_use",
                    "id": tc.get("id", ""),
                    "name": fn.get("name", ""),
                    "input": args,
                })
            if content:
                out.append({"role": "assistant", "content": content})
        elif role == "tool":
            out.append({
                "role": "user",
                "content": [{
                    "type": "tool_result",
                    "tool_use_id": msg.get("tool_call_id", ""),
                    "content": msg.get("content", ""),
                }],
            })
        elif role == "user":
            content_val = msg.get("content") or ""
            if isinstance(content_val, list):
                out.append({"role": "user", "content": content_val})
            else:
                out.append({"role": "user", "content": str(content_val)})

    # Anthropic requires alternating user/assistant turns; merge consecutive same-role messages
    merged: list[dict] = []
    for m in out:
        if merged and merged[-1]["role"] == m["role"]:
            prev = merged[-1]["content"]
            cur = m["content"]
            if isinstance(prev, list) and isinstance(cur, list):
                merged[-1]["content"] = prev + cur
            elif isinstance(prev, str) and isinstance(cur, str):
                merged[-1]["content"] = prev + "\n" + cur
            else:
                prev_list = prev if isinstance(prev, list) else [{"type": "text", "text": prev}]
                cur_list = cur if isinstance(cur, list) else [{"type": "text", "text": cur}]
                merged[-1]["content"] = prev_list + cur_list
        else:
            merged.append(dict(m))
    return merged


def _messages_to_google(messages: list[dict], system_prompt: str) -> tuple[list[dict], str]:
    """Convert to Google generateContent format. Returns (contents, system_instruction)."""
    contents = []
    for msg in messages:
        role = msg.get("role")
        if role == "system":
            continue
        if role in ("user", "assistant"):
            g_role = "user" if role == "user" else "model"
            text = msg.get("content") or ""
            parts: list[dict] = []
            if text:
                parts.append({"text": str(text)})
            for tc in msg.get("tool_calls") or []:
                fn = tc.get("function", {})
                args = fn.get("arguments") or {}
                if isinstance(args, str):
                    try:
                        args = json.loads(args)
                    except Exception:
                        args = {}
                parts.append({"functionCall": {"name": fn.get("name", ""), "args": args}})
            if parts:
                contents.append({"role": g_role, "parts": parts})
        elif role == "tool":
            raw = msg.get("content", "")
            try:
                result_obj = json.loads(raw) if isinstance(raw, str) else raw
            except Exception:
                result_obj = {"content": raw}
            contents.append({
                "role": "user",
                "parts": [{"functionResponse": {
                    "name": msg.get("name", ""),
                    "response": result_obj,
                }}],
            })
    return contents, system_prompt


# ── Request builders ─────────────────────────────────────────────────────────

def build_request(
    profile: dict,
    messages: list[dict],
    tools: list[dict] | None,
    system_prompt: str,
) -> tuple[str, dict]:
    kind = profile.get("provider_kind", "openai_compatible")
    url = _chat_url(profile)

    if kind == "anthropic":
        anthropic_msgs = _messages_to_anthropic(messages)
        body: dict[str, Any] = {
            "model": profile.get("model", "claude-sonnet-4-6"),
            "max_tokens": 4096,
            "system": system_prompt,
            "messages": anthropic_msgs,
        }
        if tools:
            body["tools"] = _openai_tools_to_anthropic(tools)
        return url, body

    if kind in ("google", "google_ai_studio"):
        contents, sys_inst = _messages_to_google(messages, system_prompt)
        body = {
            "contents": contents,
            "systemInstruction": {"parts": [{"text": sys_inst}]},
            "generationConfig": {"maxOutputTokens": 4096},
        }
        if tools:
            body["tools"] = _openai_tools_to_google(tools)
        return url, body

    if kind == "ollama":
        ollama_messages = [{"role": "system", "content": system_prompt}] + [
            _normalize_for_openai(m) for m in messages
        ]
        return url, {
            "model": profile.get("model", ""),
            "messages": ollama_messages,
            "stream": False,
        }

    # OpenAI-compatible (default): prepend system message
    openai_messages = [{"role": "system", "content": system_prompt}] + [
        _normalize_for_openai(m) for m in messages
    ]
    body = {
        "model": profile.get("model", ""),
        "messages": openai_messages,
        "stream": False,
    }
    if tools:
        body["tools"] = tools
    return url, body


def _normalize_for_openai(msg: dict) -> dict:
    """Pass OpenAI-format messages through unchanged, normalizing tool_calls args."""
    if msg.get("role") == "assistant" and msg.get("tool_calls"):
        tcs = []
        for tc in msg["tool_calls"]:
            fn = dict(tc.get("function", {}))
            args = fn.get("arguments") or {}
            if not isinstance(args, str):
                fn["arguments"] = json.dumps(args)
            tcs.append({**tc, "function": fn})
        return {**msg, "tool_calls": tcs}
    return msg


# ── Response parsers ─────────────────────────────────────────────────────────

def parse_response(profile: dict, data: dict) -> dict:
    """Normalize any provider response to an OpenAI-style assistant message."""
    kind = profile.get("provider_kind", "openai_compatible")

    if kind == "anthropic":
        return _parse_anthropic(data)
    if kind in ("google", "google_ai_studio"):
        return _parse_google(data)
    if kind == "ollama":
        return data.get("message") or {}
    # OpenAI-compatible
    choices = data.get("choices") or [{}]
    return choices[0].get("message") or {}


def _parse_anthropic(data: dict) -> dict:
    content_blocks = data.get("content") or []
    text_parts = []
    tool_calls = []
    for block in content_blocks:
        if block.get("type") == "text":
            text_parts.append(block.get("text", ""))
        elif block.get("type") == "tool_use":
            tool_calls.append({
                "id": block.get("id", ""),
                "type": "function",
                "function": {
                    "name": block.get("name", ""),
                    "arguments": json.dumps(block.get("input") or {}),
                },
            })
    msg: dict[str, Any] = {"role": "assistant", "content": "\n".join(text_parts)}
    if tool_calls:
        msg["tool_calls"] = tool_calls
    return msg


def _parse_google(data: dict) -> dict:
    candidates = data.get("candidates") or []
    if not candidates:
        return {"role": "assistant", "content": ""}
    parts = (candidates[0].get("content") or {}).get("parts") or []
    text_parts = []
    tool_calls = []
    for part in parts:
        if "text" in part:
            text_parts.append(part["text"])
        if "functionCall" in part:
            fc = part["functionCall"]
            tool_calls.append({
                "id": f"google-{fc.get('name', '')}",
                "type": "function",
                "function": {
                    "name": fc.get("name", ""),
                    "arguments": json.dumps(fc.get("args") or {}),
                },
            })
    msg: dict[str, Any] = {"role": "assistant", "content": "\n".join(text_parts)}
    if tool_calls:
        msg["tool_calls"] = tool_calls
    return msg
