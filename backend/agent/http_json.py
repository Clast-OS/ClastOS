from __future__ import annotations

import json
from typing import Any, Dict, Optional
from urllib.request import Request, urlopen


def request_json(method: str, url: str, body: Optional[Dict[str, Any]], headers: Dict[str, str]) -> Dict[str, Any]:
    payload = None if body is None else json.dumps(body).encode("utf-8")
    request = Request(url, data=payload, method=method.upper())
    for key, value in headers.items():
        request.add_header(key, value)
    if payload is not None and "Content-Type" not in headers:
        request.add_header("Content-Type", "application/json")
    with urlopen(request, timeout=30) as response:
        return json.loads(response.read().decode("utf-8") or "{}")
