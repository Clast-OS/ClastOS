import asyncio

from pydantic_ai import RunContext, Tool
from pydantic_ai.models.test import TestModel

from agent.deps import AgentDeps
from agent.runtime import run_turn


async def ping(ctx: RunContext[AgentDeps], value: str = "x") -> str:
    return "pong"


async def preview_sop_plan(ctx: RunContext[AgentDeps], command: str) -> dict:
    return {
        "status": "ready",
        "steps": [{
            "name": "VShale from ND",
            "params": {},
            "scopes": [{"scope_key": "well:full"}],
            "outputs": [{"label": "VSH_ND"}],
        }],
        "blockers": [],
        "visual_outputs": [],
    }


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


def test_run_turn_summarizes_sop_preview_tool_return():
    events = []

    async def push(kind, payload):
        events.append((kind, payload))

    deps = AgentDeps(project_id=None, user={}, thread_id="t-1", active_project_path=None)
    profile = {"provider_kind": "openrouter", "model": "demo", "api_key": "secret"}
    model = TestModel(call_tools=["preview_sop_plan"])
    model.gen_tool_args = lambda _tool_def: {"command": "/VShale_for_CRAIGS"}

    asyncio.run(run_turn(profile, "preview", deps, push, tools=[Tool(preview_sop_plan)], model=model))

    content = events[2][1]["content"]
    assert "I previewed the SOP only; no curves were written." in content
    assert "Status: `ready`" in content
    assert "VShale from ND" in content
    assert "Expected curves: VSH_ND" in content
    assert "Visual outputs: none declared" in content
