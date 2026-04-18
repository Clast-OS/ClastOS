from __future__ import annotations

from typing import Any

from .http_json import request_json


def _auth_headers(profile: dict[str, Any]) -> dict[str, str]:
    headers = dict(profile.get("headers") or {})
    token = profile.get("api_key") or profile.get("oauth_access_token")
    if token:
        headers.setdefault("Authorization", f"Bearer {token}")
    return headers


def list_models(profile: dict[str, Any]) -> list[dict[str, Any]]:
    kind = profile.get("provider_kind")
    if kind == "ollama":
        data = request_json("GET", f'{profile["base_url"].rstrip("/")}/api/tags', None, _auth_headers(profile))
        return [{"id": item["name"], "name": item["name"], "supports_tools": True} for item in data.get("models", [])]
    try:
        data = request_json("GET", f'{profile["base_url"].rstrip("/")}/models', None, _auth_headers(profile))
        models = data.get("data") or data.get("models") or []
        return [{"id": item.get("id") or item.get("name"), "name": item.get("name") or item.get("id"), "supports_tools": "tools" in (item.get("supported_parameters") or [])} for item in models]
    except Exception:
        if profile.get("model"):
            return [{"id": profile["model"], "name": profile["model"], "supports_tools": True}]
        raise


def connect_profile(profile: dict[str, Any]) -> dict[str, Any]:
    try:
        models = list_models(profile)
        return {"status": "connected", "model_count": len(models)}
    except Exception as exc:
        return {"status": "error", "message": str(exc)}
