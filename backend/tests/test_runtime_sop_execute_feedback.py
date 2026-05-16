import asyncio

from pydantic_ai import RunContext, Tool
from pydantic_ai.models.test import TestModel

from agent.deps import AgentDeps
from agent.runtime import run_turn


async def execute_sop_plan(ctx: RunContext[AgentDeps], command: str, write_enabled: bool = True) -> dict:
    return {
        "status": "done",
        "results": [{"node_id": "vsh_sp"}, {"node_id": "Vsh_ND"}],
        "persisted_outputs": [
            {"curve_name": "VSH_SP"},
            {"curve_name": "VSH_ND"},
            {"curve_name": "VSH_ND"},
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
    assert "I executed the SOP. Status: `done`" in content
    assert "Completed scopes: 2" in content
    assert "VSH_SP (1)" in content
    assert "VSH_ND (2)" in content
