from __future__ import annotations

import json
from typing import Any, Dict, Optional
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


class AgentHttpError(RuntimeError):
    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status


def _error_message(raw: str, fallback: str) -> str:
    try:
        data = json.loads(raw or "{}")
    except json.JSONDecodeError:
        return raw.strip() or fallback
    error = data.get("error")
    if isinstance(error, dict):
        message = str(error.get("message") or error.get("detail") or fallback)
        meta = error.get("metadata")
        if isinstance(meta, dict):
            extra = meta.get("raw") or meta.get("reason") or meta.get("provider_name")
            if isinstance(extra, str) and extra.strip() and extra.strip() not in message:
                return f"{message}: {extra.strip()}"
        return message
    if isinstance(error, str):
        return error
    return str(data.get("message") or data.get("detail") or fallback)


def request_json(method: str, url: str, body: Optional[Dict[str, Any]], headers: Dict[str, str]) -> Dict[str, Any]:
    payload = None if body is None else json.dumps(body).encode("utf-8")
    request = Request(url, data=payload, method=method.upper())
    for key, value in headers.items():
        request.add_header(key, value)
    if payload is not None and "Content-Type" not in headers:
        request.add_header("Content-Type", "application/json")
    try:
        with urlopen(request, timeout=30) as response:
            return json.loads(response.read().decode("utf-8") or "{}")
    except HTTPError as exc:
        raw = exc.read().decode("utf-8", errors="replace")
        raise AgentHttpError(exc.code, _error_message(raw, str(exc.reason))) from exc
    except URLError as exc:
        raise RuntimeError(str(exc.reason)) from exc
