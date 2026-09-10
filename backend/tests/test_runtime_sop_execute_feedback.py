import asyncio

from pydantic_ai import RunContext, Tool
from pydantic_ai.messages import FunctionToolResultEvent, ToolReturnPart
from pydantic_ai.models.test import TestModel

from agent.deps import AgentDeps
from agent.runtime import run_turn


async def execute_sop_plan(ctx: RunContext[AgentDeps], command: str, write_enabled: bool = True) -> dict:
    return {
        "status": "done",
        "results": [{"scope_key": "well-a:full"}, {"scope_key": "well-b:full"}],
        "persisted_outputs": [
            {"curve_name": "VSH_SP", "well_id": "well-a"},
            {"curve_name": "VSH_ND", "well_id": "well-b"},
            {"curve_name": "VSH_ND", "well_id": "well-b"},
        ],
        "visual_outputs": [],
    }


def test_run_turn_summarizes_sop_execution_tool_return():
    events = []

    async def push(kind, payload):
        events.append((kind, payload))

    deps = AgentDeps(project_id=None, user={}, thread_id="t-1", active_project_path=None)
    profile = {"provider_kind": "openrouter", "model": "demo", "api_key": "secret"}
    model = TestModel(call_tools=["execute_sop_plan"])
    model.gen_tool_args = lambda _tool_def: {"command": "/VShale_for_CRAIGS", "write_enabled": True}

    asyncio.run(run_turn(profile, "execute", deps, push, tools=[Tool(execute_sop_plan)], model=model))

    content = events[2][1]["content"]
    assert content.startswith("Done, I ran the SOP successfully")
    assert "across 2 wells (2 execution scopes)" in content
    assert "saved 3 curves" in content
    assert "VSH_SP (1)" in content
    assert "VSH_ND (2)" in content


def test_run_turn_summarizes_sop_from_tool_event_when_history_is_generic(monkeypatch):
    events = []
    payload = {"status": "done", "results": [{"scope_key": "well-a:full"}], "persisted_outputs": []}

    class Result:
        output = "Hello! I'm the ClastOS Agent."

        def all_messages(self):
            return []

    class AgentSpy:
        async def run(self, _message, **kwargs):
            async def stream():
                yield FunctionToolResultEvent(ToolReturnPart("execute_sop_plan", payload, "call-1"))
            await kwargs["event_stream_handler"](None, stream())
            return Result()

    async def push(kind, data):
        events.append((kind, data))

    monkeypatch.setattr("agent.runtime.build_agent", lambda *_args, **_kwargs: AgentSpy())
    deps = AgentDeps(project_id=None, user={}, thread_id="t-1", active_project_path=None)
    asyncio.run(run_turn({"provider_kind": "ollama", "model": "gemma"}, "execute", deps, push))
    assert events[-2][1]["content"].startswith("Done, I ran the SOP successfully")
