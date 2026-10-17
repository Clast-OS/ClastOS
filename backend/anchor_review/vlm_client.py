"""VLM client abstraction with dependency injection.

Defines a ``VLMClient`` protocol so tests can inject a mock.  One concrete
backend is provided: an OpenAI-compatible HTTP endpoint (what llama.cpp server
and Ollama expose).  No network calls are made at import time.
"""

from __future__ import annotations

import base64
import json
from typing import Any, Dict, List, Optional, Protocol

import urllib.request
import urllib.error

from .config import ReviewConfig
from .schema import VLMResponse, safe_parse


class VLMClient(Protocol):
    def infer(self, images: List[bytes], prompt: str, schema: Any = None) -> Optional[dict]:
        ...


class MockVLMClient:
    """Deterministic mock for tests."""

    def __init__(self, response: Optional[dict] = None, raises: Optional[Exception] = None):
        self.response = response if response is not None else {"window_verdict": "unsure", "edits": []}
        self.raises = raises
        self.calls: List[dict] = []

    def infer(self, images, prompt, schema=None):
        self.calls.append({"n_images": len(images), "prompt": prompt})
        if self.raises is not None:
            raise self.raises
        return self.response


class OpenAICompatClient:
    def __init__(self, cfg: ReviewConfig):
        self.cfg = cfg

    def infer(self, images: List[bytes], prompt: str, schema: Any = None) -> Optional[dict]:
        url = self.cfg.vlm_base_url.rstrip("/") + "/v1/chat/completions"
        content = [{"type": "text", "text": prompt}]
        for img in images:
            b64 = base64.b64encode(img).decode("ascii")
            content.append({"type": "image_url", "image_url": {"url": f"data:image/png;base64,{b64}"}})
        body = {
            "model": self.cfg.vlm_model,
            "messages": [{"role": "user", "content": content}],
            "temperature": self.cfg.vlm_temperature,
            "max_tokens": 512,
        }
        data = json.dumps(body).encode("utf-8")
        req = urllib.request.Request(url, data=data, headers={"Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=self.cfg.vlm_timeout_s) as resp:
                raw = json.loads(resp.read().decode("utf-8"))
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError):
            return None
        try:
            text = raw["choices"][0]["message"]["content"]
        except (KeyError, IndexError, TypeError):
            return None
        # try to parse JSON from text
        try:
            return json.loads(text)
        except json.JSONDecodeError:
            # try to extract a JSON object
            start = text.find("{")
            end = text.rfind("}")
            if start != -1 and end != -1 and end > start:
                try:
                    return json.loads(text[start:end + 1])
                except json.JSONDecodeError:
                    return None
            return None


def make_client(cfg: ReviewConfig) -> VLMClient:
    if not cfg.vlm_enabled:
        return MockVLMClient({"window_verdict": "unsure", "edits": []})
    return OpenAICompatClient(cfg)
