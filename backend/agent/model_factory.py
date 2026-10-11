from typing import Any

# Provider SDKs import lazily inside build_model: anthropic pulls the
# google-genai chain (+PIL, ~40MB) that no boot or non-Gemini path needs.
from .providers import provider_meta

DEFAULT_KEYS = {"ollama": "ollama", "vllm": "vllm", "llama_cpp": "llama_cpp"}
GOOGLE_KINDS = {"google", "google_ai_studio"}
OPENAI_COMPAT = {"openai", "openai_compatible", "openrouter", "ollama", "qwen", "qwen_model_studio", "vllm", "kilo_gateway", "llama_cpp"}

# Providers cap completion output well below what a long tool-call turn
# needs unless the client asks for more; until a profile opts out, ask
# for a generous completion budget on every request.
DEFAULT_MAX_TOKENS = 16384


def model_settings(profile: dict[str, Any]) -> dict[str, Any]:
    """Per-request model settings.

    max_tokens defaults high (long agent turns truncate mid-response at
    provider defaults); a profile's explicit max_tokens wins, and 0 or an
    invalid value falls back to the provider default (no setting sent).

    Ollama thinking models burn the entire completion budget reasoning before
    emitting anything, which surfaces as "token limit exceeded before any
    response"; verified against gemma4 that reasoning_effort=none suppresses
    it, so tool turns disable thinking for Ollama profiles.
    """
    raw = profile.get("max_tokens")
    try:
        value = int(raw) if raw is not None else DEFAULT_MAX_TOKENS
    except (TypeError, ValueError):
        value = DEFAULT_MAX_TOKENS
    settings: dict[str, Any] = {}
    if value > 0:
        settings["max_tokens"] = value
    if _kind(profile) == "ollama":
        settings["openai_reasoning_effort"] = "none"
    return settings


def _kind(profile: dict[str, Any]) -> str:
    return profile.get("provider_kind", "openai_compatible")


def _base_url(profile: dict[str, Any]) -> str:
    meta = provider_meta(_kind(profile))
    return (profile.get("base_url") or meta.get("base_url") or "").rstrip("/")


def _compat_url(kind: str, base_url: str) -> str:
    if not base_url or base_url.endswith("/v1") or kind not in {"ollama", "vllm", "llama_cpp"}:
        return base_url
    return f"{base_url}/v1"


def build_model(profile: dict[str, Any]):
    if profile.get("supports_tools") is False:
        raise ValueError("Selected model does not support tools.")
    model_name = profile.get("model")
    if not model_name:
        raise ValueError("Model is required.")
    kind = _kind(profile)
    token = profile.get("api_key") or profile.get("oauth_access_token")
    if kind == "anthropic":
        from pydantic_ai.models.anthropic import AnthropicModel
        from pydantic_ai.providers.anthropic import AnthropicProvider

        return AnthropicModel(model_name, provider=AnthropicProvider(api_key=token, base_url=_base_url(profile) or None))
    if kind in GOOGLE_KINDS:
        from pydantic_ai.models.google import GoogleModel
        from pydantic_ai.providers.google import GoogleProvider

        return GoogleModel(model_name, provider=GoogleProvider(api_key=token, base_url=_base_url(profile) or None))
    from pydantic_ai.models.openai import OpenAIChatModel as OpenAIModel
    from pydantic_ai.providers.openai import OpenAIProvider

    if kind in OPENAI_COMPAT:
        base_url = _compat_url(kind, _base_url(profile)) or None
        return OpenAIModel(model_name, provider=OpenAIProvider(base_url=base_url, api_key=token or DEFAULT_KEYS.get(kind)))
    return OpenAIModel(model_name, provider=OpenAIProvider(base_url=_base_url(profile) or None, api_key=token))
