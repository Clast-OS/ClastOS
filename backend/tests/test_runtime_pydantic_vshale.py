import asyncio

from database.connection_project import get_active_project
from pydantic_ai.models.test import TestModel
from tests.workflow_fixtures import workflow_client  # noqa: F401

from agent.deps import AgentDeps
from agent.runtime import run_turn


def test_run_turn_executes_real_calculate_vshale_tool(workflow_client):
    events = []

    async def push(kind, payload):
        events.append((kind, payload))

    active = get_active_project()
    deps = AgentDeps(
        project_id=active["project_id"],
        user={},
        thread_id="t-vsh",
        active_project_path=active["project_path"],
    )
    model = TestModel(call_tools=["calculate_vshale"])
    model.gen_tool_args = lambda _tool_def: {
        "gr_min": 10,
        "gr_max": 100,
        "method": "linear",
        "well_names_or_ids": ["all"],
        "output_dataset": "Vsh_Results",
    }
    profile = {"provider_kind": "openrouter", "model": "demo", "api_key": "secret"}
    result = asyncio.run(run_turn(profile, "hello", deps, push, model=model))
    assert '"calculate_vshale"' in result.output
    assert [kind for kind, _ in events] == ["tool", "tool", "assistant", "done"]
    assert events[0][1]["name"] == "calculate_vshale"
    assert '"wells_processed":2' in events[2][1]["content"]
