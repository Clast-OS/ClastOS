from __future__ import annotations

import json
from typing import Optional

from .http_json import request_json
from .model_ops import _auth_headers
from .runtime_store import thread_store
from .tool_defs import tool_schemas
from .tool_exec import execute_tool


def _chat_url(profile: dict) -> str:
    if profile.get("provider_kind") == "ollama":
        return f'{profile["base_url"].rstrip("/")}/api/chat'
    return f'{profile["base_url"].rstrip("/")}/chat/completions'


def _chat_once(profile: dict, messages: list[dict], tools: Optional[list[dict]]) -> dict:
    body = {"model": profile.get("model"), "messages": messages, "stream": False}
    if tools:
        body["tools"] = tools
    return request_json("POST", _chat_url(profile), body, _auth_headers(profile))


def run_chat(profile: dict, thread_id: str, message: str) -> dict:
    thread = thread_store.get(thread_id) or thread_store.create(profile["id"])
    thread["messages"].append({"role": "user", "content": message})
    tools = tool_schemas() if profile.get("provider_kind") != "ollama" else None
    for _ in range(4):
        data = _chat_once(profile, thread["messages"], tools)
        msg = data.get("choices", [{}])[0].get("message") or data.get("message") or {}
        tool_calls = msg.get("tool_calls") or []
        if not tool_calls:
            text = msg.get("content") or ""
            thread["messages"].append({"role": "assistant", "content": text})
            thread_store.event(thread["thread_id"], "assistant", {"content": text})
            return thread
        thread["messages"].append({"role": "assistant", "content": msg.get("content") or "", "tool_calls": tool_calls})
        for call in tool_calls:
            args = call["function"].get("arguments") or {}
            if isinstance(args, str):
                args = json.loads(args or "{}")
            result = execute_tool(call["function"]["name"], args)
            thread["messages"].append({"role": "tool", "tool_call_id": call.get("id"), "name": call["function"]["name"], "content": json.dumps(result)})
            thread_store.event(thread["thread_id"], "tool", {"name": call["function"]["name"]})
    raise RuntimeError("Agent tool loop exceeded maximum steps")
