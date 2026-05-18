"""Tests for HTTP request retry logic and error parsing."""
import io
import json
import time
from http.client import HTTPMessage
from unittest.mock import patch
from urllib.error import HTTPError

from agent.http_json import request_json, AgentHttpError, _error_message


def _http_error(status: int = 429, retry_after: str | None = None):
    hdrs = HTTPMessage()
    if retry_after is not None:
        hdrs.add_header("Retry-After", retry_after)
    body = json.dumps({"error": {"message": "rate limited"}}).encode()
    return HTTPError("http://example.com", status, "Error", hdrs, io.BytesIO(body))


class _FakeResponse:
    def __init__(self, data: bytes):
        self._data = data
    def read(self):
        return self._data
    def __enter__(self):
        return self
    def __exit__(self, *args):
        pass


def test_retry_after_honored_when_present():
    """Uses Retry-After header value to override exponential backoff."""
    sleeps = []
    call_count = 0

    def fake_urlopen(*_a, **_kw):
        nonlocal call_count
        call_count += 1
        if call_count < 3:
            raise _http_error(retry_after="5")
        return _FakeResponse(json.dumps({"ok": True}).encode())

    with patch("agent.http_json.urlopen", fake_urlopen), \
         patch("agent.http_json._time.sleep", lambda s: sleeps.append(s)):
        result = request_json("GET", "http://example.com", None, {})

    assert result == {"ok": True}
    assert call_count == 3
    assert sleeps == [5, 5], f"Expected [5, 5], got {sleeps}"


def test_retry_after_falls_back_to_exponential_on_date_string():
    """Non-integer Retry-After (RFC 1123 date) falls back to exponential backoff."""
    sleeps = []
    call_count = 0

    def fake_urlopen(*_a, **_kw):
        nonlocal call_count
        call_count += 1
        if call_count < 3:
            raise _http_error(retry_after="Thu, 01 Dec 2024 16:00:00 GMT")
        return _FakeResponse(json.dumps({"ok": True}).encode())

    with patch("agent.http_json.urlopen", fake_urlopen), \
         patch("agent.http_json._time.sleep", lambda s: sleeps.append(s)):
        result = request_json("GET", "http://example.com", None, {})

    assert result == {"ok": True}
    assert call_count == 3
    assert sleeps == [1, 2], f"Expected [1, 2], got {sleeps}"


def test_retry_after_falls_back_to_exponential_when_missing():
    """Absent Retry-After header uses default exponential backoff."""
    sleeps = []
    call_count = 0

    def fake_urlopen(*_a, **_kw):
        nonlocal call_count
        call_count += 1
        if call_count < 3:
            raise _http_error()
        return _FakeResponse(json.dumps({"ok": True}).encode())

    with patch("agent.http_json.urlopen", fake_urlopen), \
         patch("agent.http_json._time.sleep", lambda s: sleeps.append(s)):
        result = request_json("GET", "http://example.com", None, {})

    assert result == {"ok": True}
    assert call_count == 3
    assert sleeps == [1, 2], f"Expected [1, 2], got {sleeps}"


def test_non_retryable_status_does_not_retry():
    """4xx errors (non-429) raise immediately without retrying."""
    def fake_urlopen(*_a, **_kw):
        raise _http_error(status=400)

    with patch("agent.http_json.urlopen", fake_urlopen):
        try:
            request_json("GET", "http://example.com", None, {})
            assert False, "Expected AgentHttpError"
        except AgentHttpError as exc:
            assert exc.status == 400
