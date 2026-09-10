from __future__ import annotations

import json
import logging
import time as _time
from typing import Any, Dict, Optional
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

logger = logging.getLogger(__name__)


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


def _retryable(status: int) -> bool:
    return status >= 500 or status == 429


def _safe_url(url: str) -> str:
    # Provider URLs can carry secrets in the query string (e.g. Google
    # ?key=). Never let those reach the logs.
    return url.split("?", 1)[0]


def request_json(
    method: str, url: str, body: Optional[Dict[str, Any]], headers: Dict[str, str],
    retries: int = 3,
) -> Dict[str, Any]:
    payload = None if body is None else json.dumps(body).encode("utf-8")
    request = Request(url, data=payload, method=method.upper())
    for key, value in headers.items():
        request.add_header(key, value)
    if payload is not None and "Content-Type" not in headers:
        request.add_header("Content-Type", "application/json")

    last_error: Exception | None = None
    for attempt in range(1, retries + 1):
        try:
            with urlopen(request, timeout=30) as response:
                return json.loads(response.read().decode("utf-8") or "{}")
        except HTTPError as exc:
            raw = exc.read().decode("utf-8", errors="replace")
            last_error = AgentHttpError(exc.code, _error_message(raw, str(exc.reason)))
            if not _retryable(exc.code) or attempt == retries:
                raise last_error from exc
            try:
                wait = int(exc.headers.get("Retry-After", ""))
            except (ValueError, TypeError):
                wait = 2 ** (attempt - 1)
            logger.warning("HTTP %d on %s, retrying in %ds (attempt %d/%d)", exc.code, _safe_url(url), wait, attempt, retries)
            _time.sleep(wait)
        except URLError as exc:
            last_error = RuntimeError(str(exc.reason))
            if attempt == retries:
                raise last_error from exc
            wait = 2 ** (attempt - 1)
            logger.warning("URL error on %s, retrying in %ds (attempt %d/%d)", _safe_url(url), wait, attempt, retries)
            _time.sleep(wait)

    raise last_error or RuntimeError("Request failed after retries")
