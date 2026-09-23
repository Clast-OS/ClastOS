import pytest

from agent.model_factory import build_model


@pytest.mark.parametrize(("kind", "model_name", "provider_name", "url_suffix"), [
    ("openai_compatible", "OpenAIChatModel", "OpenAIProvider", "/v1/"),
    ("openrouter", "OpenAIChatModel", "OpenAIProvider", "/api/v1/"),
    ("anthropic", "AnthropicModel", "AnthropicProvider", "/v1/"),
    ("google_ai_studio", "GoogleModel", "GoogleProvider", "/v1beta"),
    ("ollama", "OpenAIChatModel", "OpenAIProvider", "/v1/"),
    ("qwen_model_studio", "OpenAIChatModel", "OpenAIProvider", "/compatible-mode/v1/"),
    ("vllm", "OpenAIChatModel", "OpenAIProvider", "/v1/"),
    ("llama_cpp", "OpenAIChatModel", "OpenAIProvider", "/v1/"),
])
def test_build_model_maps_provider_kinds(kind, model_name, provider_name, url_suffix):
    model = build_model({"provider_kind": kind, "model": "demo-model", "api_key": "secret"})
    assert type(model).__name__ == model_name
    assert type(model._provider).__name__ == provider_name
    assert str(model._provider.base_url).endswith(url_suffix)


def test_build_model_rejects_profiles_with_tools_disabled():
    with pytest.raises(ValueError, match="does not support tools"):
        build_model({"provider_kind": "openrouter", "model": "demo", "supports_tools": False})


def test_build_model_llama_cpp_appends_v1_to_bare_base_url():
    model = build_model({"provider_kind": "llama_cpp", "model": "bonsai-2-27b", "base_url": "http://127.0.0.1:8080"})
    assert str(model._provider.base_url) == "http://127.0.0.1:8080/v1/"


def test_build_model_llama_cpp_supplies_fallback_key_without_secret():
    model = build_model({"provider_kind": "llama_cpp", "model": "bonsai-2-27b", "base_url": "http://127.0.0.1:8080/v1"})
    assert model._provider.client.api_key == "llama_cpp"
