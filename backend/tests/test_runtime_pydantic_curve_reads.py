import asyncio

from database.connection_project import get_active_project
from pydantic_ai.models.test import TestModel
from tests.workflow_fixtures import workflow_client  # noqa: F401

from agent.deps import AgentDeps
from agent.runtime import run_turn
from tests.agent_tool_runtime import invoke_tool


def test_run_turn_reads_curve_data_with_default_tool_registry(workflow_client):
    events = []

    async def push(kind, payload):
        events.append((kind, payload))

    active = get_active_project()
    deps = AgentDeps(active["project_id"], {}, "t-curves", active["project_path"])
    model = TestModel(call_tools=["read_curve_data"])
    well_id = invoke_tool("list_wells", {})["wells"][0]["well_id"]
    curve_id = invoke_tool("list_curves", {"well_id": well_id})["curves"][0]["curve_id"]
    model.gen_tool_args = lambda _tool: {"curve_id": curve_id, "max_points": 1000}
    profile = {"provider_kind": "openrouter", "model": "demo", "api_key": "secret"}
    result = asyncio.run(run_turn(profile, "hello", deps, push, model=model))
    assert '"read_curve_data"' in result.output
    assert '"curve_id"' in events[2][1]["content"]
    assert [kind for kind, _ in events] == ["tool", "tool", "assistant", "done"]
