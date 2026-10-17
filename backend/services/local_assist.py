"""Generic local-model structured-output assist.

Keeps model invocation behind one plain helper so feature-specific services
(depth alignment, future assist paths) do not re-implement profile resolution,
local-server auto-start, or PydanticAI wiring.
"""
from __future__ import annotations

from typing import Any, Sequence, Type, TypeVar

from pydantic import BaseModel

from agent.local_server import ensure_local_server
from agent.model_factory import build_model
from agent.store import get_default_profile
from pydantic_ai import Agent
from pydantic_ai.messages import BinaryContent
from pydantic_ai.settings import ModelSettings

T = TypeVar("T", bound=BaseModel)


def _run_settings(
    max_tokens: int | None, profile: dict[str, Any] | None = None
) -> ModelSettings | None:
    """Completion budget + thinking policy for one structured assist call.

    Reasoning models think out loud: without a cap the server generates to
    context end (mid-decode 500 once KV is full), and even with a cap they can
    burn the whole budget mid-thought and never emit the JSON (server log
    showed eval time pinned at max_tokens, n_tokens 6600/8192, on every
    attempt).

    Assist answers are short structured objects, so llama.cpp profiles disable
    thinking per request through the server's native ``chat_template_kwargs``
    hook. Templates that never read ``enable_thinking`` (non-thinking models)
    simply ignore the kwarg.
    """
    settings: ModelSettings = {}
    if max_tokens is not None:
        if max_tokens <= 0:
            raise ValueError("max_tokens must be positive.")
        settings["max_tokens"] = max_tokens
    if profile and profile.get("provider_kind") == "llama_cpp":
        settings["extra_body"] = {"chat_template_kwargs": {"enable_thinking": False}}
    return settings or None


async def run_structured(
    profile: dict[str, Any] | None,
    system_prompt: str,
    user_prompt: str,
    output_type: Type[T],
    retries: int = 2,
    max_tokens: int | None = None,
) -> T:
    """Run one structured-output turn and return the validated Pydantic object."""
    if profile is None:
        profile = get_default_profile()
    if profile is None:
        raise RuntimeError(
            "No local model profile is configured. Open Agent settings, add a "
            "llama_cpp/Ollama/vLLM profile (Ternary-Bonsai-2-9B recommended), "
            "and set it as default."
        )
    ensure_local_server(profile)
    model = build_model(profile)
    agent: Agent[Any, T] = Agent(
        model,
        system_prompt=system_prompt,
        output_type=output_type,
        retries=retries,
    )
    result = await agent.run(user_prompt, model_settings=_run_settings(max_tokens, profile))
    return result.output


async def run_structured_vision(
    profile: dict[str, Any] | None,
    system_prompt: str,
    user_prompt: str,
    images: Sequence[bytes],
    output_type: Type[T],
    retries: int = 2,
    max_tokens: int | None = None,
) -> T:
    """Structured-output turn with attached images (text + vision second opinion).

    Images are sent as PNG bytes (image/png). Vision requires a model that
    actually supports image input (e.g. a profile with an mmproj); text-only
    models return an error from the server, which the caller surfaces.
    """
    if profile is None:
        profile = get_default_profile()
    if profile is None:
        raise RuntimeError(
            "No local model profile is configured. Open Agent settings, add a "
            "llama_cpp/Ollama/vLLM profile (Ternary-Bonsai-2-9B recommended), "
            "and set it as default."
        )
    ensure_local_server(profile)
    model = build_model(profile)
    content: list[Any] = [user_prompt]
    for image in images:
        content.append(BinaryContent(data=image, media_type="image/png"))
    agent: Agent[Any, T] = Agent(
        model,
        system_prompt=system_prompt,
        output_type=output_type,
        retries=retries,
    )
    result = await agent.run(content, model_settings=_run_settings(max_tokens, profile))
    return result.output


def resolve_profile(profile_id: str | None = None) -> dict[str, Any] | None:
    """Resolve a profile by id or fall back to the default."""
    if profile_id:
        from agent.store import get_profile

        try:
            return get_profile(profile_id)
        except KeyError:
            raise ValueError(f"Agent profile {profile_id!r} was not found.")
    return get_default_profile()
