from typing import Any


PROVIDERS: dict[str, dict[str, Any]] = {
    "openai_compatible": {
        "label": "OpenAI Compatible", "stability": "GA",
        "base_url": "https://api.openai.com/v1", "supports_oauth": False, "requires_api_key": True,
    },
    "openrouter": {
        "label": "OpenRouter", "stability": "GA",
        "base_url": "https://openrouter.ai/api/v1", "supports_oauth": False, "requires_api_key": True,
    },
    "anthropic": {
        "label": "Anthropic", "stability": "GA",
        "base_url": "https://api.anthropic.com/v1", "supports_oauth": False, "requires_api_key": True,
    },
    "google_ai_studio": {
        "label": "Google AI Studio", "stability": "Beta",
        "base_url": "https://generativelanguage.googleapis.com/v1beta", "supports_oauth": False, "requires_api_key": True,
    },
    "vertex": {
        "label": "Google Vertex AI", "stability": "Experimental",
        "base_url": "", "supports_oauth": False, "requires_api_key": True,
    },
    "ollama": {
        "label": "Ollama", "stability": "GA",
        "base_url": "http://127.0.0.1:11434", "supports_oauth": False, "requires_api_key": False,
    },
    "vllm": {
        "label": "vLLM", "stability": "GA",
        "base_url": "http://127.0.0.1:8001/v1", "supports_oauth": False, "requires_api_key": False,
    },
    "llama_cpp": {
        "label": "llama.cpp", "stability": "GA",
        "base_url": "http://127.0.0.1:8080/v1", "supports_oauth": False, "requires_api_key": False,
    },
    "qwen_model_studio": {
        "label": "Qwen Model Studio", "stability": "Beta",
        "base_url": "https://dashscope-intl.aliyuncs.com/compatible-mode/v1", "supports_oauth": False, "requires_api_key": True,
    },
    "kilo_gateway": {
        "label": "Kilo Gateway", "stability": "Experimental",
        "base_url": "", "supports_oauth": False, "requires_api_key": True,
    },
}


def provider_defs() -> list[dict[str, Any]]:
    return [{"kind": kind, **meta} for kind, meta in PROVIDERS.items()]


def provider_meta(kind: str) -> dict[str, Any]:
    return PROVIDERS.get(kind, PROVIDERS["openai_compatible"])


def provider_requires_api_key(kind: str) -> bool:
    return bool(provider_meta(kind).get("requires_api_key", True))
