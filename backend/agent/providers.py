from typing import Any


PROVIDERS: dict[str, dict[str, Any]] = {
    "openai_compatible": {"label": "OpenAI Compatible", "stability": "GA", "base_url": "", "supports_oauth": False},
    "openrouter": {"label": "OpenRouter", "stability": "GA", "base_url": "https://openrouter.ai/api/v1", "supports_oauth": True},
    "qwen_model_studio": {"label": "Qwen Model Studio", "stability": "Beta", "base_url": "https://dashscope-intl.aliyuncs.com/compatible-mode/v1", "supports_oauth": True},
    "kilo_gateway": {"label": "Kilo Gateway", "stability": "Experimental", "base_url": "", "supports_oauth": False},
    "anthropic": {"label": "Anthropic", "stability": "Experimental", "base_url": "https://api.anthropic.com/v1", "supports_oauth": False},
    "google": {"label": "Google", "stability": "Experimental", "base_url": "", "supports_oauth": False},
    "vertex": {"label": "Vertex", "stability": "Experimental", "base_url": "", "supports_oauth": False},
    "ollama": {"label": "Ollama", "stability": "GA", "base_url": "http://127.0.0.1:11434", "supports_oauth": False},
    "vllm": {"label": "vLLM", "stability": "GA", "base_url": "http://127.0.0.1:8001/v1", "supports_oauth": False},
}


def provider_defs() -> list[dict[str, Any]]:
    return [{"kind": kind, **meta} for kind, meta in PROVIDERS.items()]


def provider_meta(kind: str) -> dict[str, Any]:
    return PROVIDERS.get(kind, PROVIDERS["openai_compatible"])
