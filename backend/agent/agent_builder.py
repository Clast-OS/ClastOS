from typing import Any, Sequence

from pydantic_ai import Agent
from pydantic_ai.messages import ModelMessage, ModelMessagesTypeAdapter
from pydantic_ai.tools import DeferredToolRequests, DeferredToolResults

from .deps import AgentDeps
from .model_factory import build_model
from .prompt_rules import BASE_PROMPT
from .tools import get_tools


def build_agent(profile: dict[str, Any], *, system_prompt: str = "", tools: Sequence[Any] | None = None, model: Any = None) -> Agent[AgentDeps, Any]:
    return Agent(
        model or build_model(profile),
        deps_type=AgentDeps,
        system_prompt=system_prompt or BASE_PROMPT,
        output_type=[str, DeferredToolRequests],
        retries=2,
        tools=list(tools) if tools is not None else get_tools(),
        defer_model_check=True,
    )


def load_messages(raw: bytes | str | None) -> list[ModelMessage]:
    if not raw:
        return []
    return ModelMessagesTypeAdapter.validate_json(raw.encode() if isinstance(raw, str) else raw)


def approval_results(approval_id: str, approved: bool) -> DeferredToolResults:
    return DeferredToolResults(approvals={approval_id: approved})
