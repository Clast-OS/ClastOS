from __future__ import annotations

from typing import Any

from pydantic_ai import Agent

from .error_text import provider_error_text
from .http_json import request_json
from .model_factory import build_model
from .providers import provider_requires_api_key

QWEN_FALLBACK_MODELS = [
    "qwen-plus",
    "qwen-turbo",
    "qwen-max",
    "qwen3-coder-plus",
    "qwen3-coder-flash",
    "qwq-plus",
]


def _auth_headers(profile: dict[str, Any]) -> dict[str, str]:
    headers = dict(profile.get("headers") or {})
    token = profile.get("api_key") or profile.get("oauth_access_token")
    kind = profile.get("provider_kind", "openai_compatible")
    if token:
        if kind == "anthropic":
            headers.setdefault("x-api-key", token)
            headers.setdefault("anthropic-version", "2023-06-01")
        else:
            headers.setdefault("Authorization", f"Bearer {token}")
    return headers


def list_models(profile: dict[str, Any]) -> list[dict[str, Any]]:
    kind = profile.get("provider_kind", "openai_compatible")
    base = profile["base_url"].rstrip("/")

    if kind == "ollama":
        data = request_json("GET", f"{base}/api/tags", None, _auth_headers(profile))
        return [{"id": m["name"], "name": m["name"], "supports_tools": True}
                for m in data.get("models", [])]

    if kind == "anthropic":
        data = request_json("GET", f"{base}/models", None, _auth_headers(profile))
        models = data.get("data") or []
        return [{"id": m.get("id", ""), "name": m.get("display_name") or m.get("id", ""),
                 "supports_tools": True}
                for m in models]

    if kind in ("google", "google_ai_studio"):
        token = profile.get("api_key", "")
        url = f"{base}/models?key={token}" if token else f"{base}/models"
        data = request_json("GET", url, None, {})
        models = data.get("models") or []
        return [{"id": m.get("name", ""), "name": m.get("displayName") or m.get("name", ""),
                 "supports_tools": True}
                for m in models if "generateContent" in (m.get("supportedGenerationMethods") or [])]

    if kind == "qwen_model_studio":
        try:
            data = request_json("GET", f"{base}/models", None, _auth_headers(profile))
            models = data.get("data") or data.get("models") or []
            return [{"id": m.get("id") or m.get("name"), "name": m.get("name") or m.get("id"),
                     "supports_tools": "tools" in (m.get("supported_parameters") or [])}
                    for m in models]
        except Exception:
            selected = profile.get("model", "")
            names = [selected] if selected else []
            names.extend(name for name in QWEN_FALLBACK_MODELS if name != selected)
            return [{"id": name, "name": name, "supports_tools": True} for name in names]

    if kind == "llama_cpp":
        # Auto-start first when configured: a stopped local server is the
        # normal state, not an error. Failures here already carry
        # plain-English guidance (missing binary/GGUF, port busy, ...).
        from .local_server import ensure_local_server

        try:
            ensure_local_server(profile)
        except RuntimeError:
            raise
        except Exception as exc:
            raise RuntimeError(f"Auto-start failed: {exc}") from exc
        try:
            data = request_json("GET", f"{base}/models", None, _auth_headers(profile))
        except Exception as exc:
            detail = str(exc).lower()
            if not any(marker in detail for marker in ("connection refused", "connection reset", "timed out", "timeout")):
                raise
            # A local server that is not running is the common first-run state, so
            # fail fast with an actionable message instead of a raw errno string.
            raise RuntimeError(
                f"Could not reach the llama.cpp server at {base}. "
                "Make sure llama-server is running with your GGUF, then load models again."
            ) from exc
        models = data.get("data") or data.get("models") or []
        # llama.cpp /v1/models omits vLLM-style supported_parameters, so the generic
        # branch below would mark every model non-tool-capable. The server itself
        # accepts OpenAI-style tools whenever the model's chat template allows it,
        # so treat listed models as tool-capable (same precedent as Ollama above).
        return [{"id": m.get("id") or m.get("name"), "name": m.get("name") or m.get("id"),
                 "supports_tools": True}
                for m in models]

    # OpenAI-compatible (openrouter, vllm, openai_compatible, kilo_gateway, etc.)
    try:
        data = request_json("GET", f"{base}/models", None, _auth_headers(profile))
        models = data.get("data") or data.get("models") or []
        return [{"id": m.get("id") or m.get("name"), "name": m.get("name") or m.get("id"),
                 "supports_tools": "tools" in (m.get("supported_parameters") or [])}
                for m in models]
    except Exception:
        if profile.get("model"):
            return [{"id": profile["model"], "name": profile["model"], "supports_tools": True}]
        raise


def _selected_model_supports_tools(profile: dict[str, Any], models: list[dict[str, Any]]) -> bool:
    selected = profile.get("model", "")
    if not selected:
        return False
    match = next((model for model in models if model.get("id") == selected), None)
    return bool(match and match.get("supports_tools"))


def _probe_model(profile: dict[str, Any], models: list[dict[str, Any]]) -> None:
    model_name = profile.get("model") or next((item.get("id") for item in models if item.get("id")), None)
    if not model_name:
        return
    agent = Agent(
        build_model({**profile, "model": model_name, "supports_tools": True}),
        output_type=str,
        system_prompt="Reply with OK only.",
        defer_model_check=True,
    )
    agent.run_sync("OK")


def connect_profile(profile: dict[str, Any]) -> dict[str, Any]:
    try:
        token = profile.get("api_key") or profile.get("oauth_access_token")
        if provider_requires_api_key(profile.get("provider_kind", "openai_compatible")) and not token:
            return {"status": "error", "message": "API key required. Save credentials for this provider before testing chat."}
        models = list_models(profile)
        selected_supports_tools = _selected_model_supports_tools(profile, models)
        if selected_supports_tools or not profile.get("model"):
            _probe_model(profile, models)
        tool_models = [m for m in models if m.get("supports_tools")]
        return {
            "status": "connected",
            "model_count": len(models),
            "tool_capable_count": len(tool_models),
            "selected_model_supports_tools": selected_supports_tools,
            "message": "" if selected_supports_tools else "Connected. The selected model does not support tools, so the agent will chat without tool use.",
        }
    except Exception as exc:
        return {"status": "error", "message": provider_error_text(exc), "raw": str(exc)}
