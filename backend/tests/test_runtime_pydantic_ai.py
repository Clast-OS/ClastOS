import asyncio

from pydantic_ai import RunContext, Tool
from pydantic_ai.models.test import TestModel

from agent.deps import AgentDeps
from agent.runtime import run_turn


async def ping(ctx: RunContext[AgentDeps], value: str = "x") -> str:
    return "pong"


def test_run_turn_emits_tool_events_then_final_assistant():
    events = []

    async def push(kind, payload):
        events.append((kind, payload))

    deps = AgentDeps(project_id=None, user={}, thread_id="t-1", active_project_path=None)
    profile = {"provider_kind": "openrouter", "model": "demo", "api_key": "secret"}
    asyncio.run(run_turn(profile, "hello", deps, push, tools=[Tool(ping)], model=TestModel(call_tools=["ping"])))
    assert [kind for kind, _ in events] == ["tool", "tool", "assistant", "done"]
    assert events[0][1]["status"] == "started"
    assert events[1][1]["status"] == "completed"
    assert events[2][1]["content"] == '{"ping":"pong"}'
