import asyncio

from database.connection_project import get_active_project
from pydantic_ai.models.test import TestModel
from tests.workflow_fixtures import workflow_client  # noqa: F401

from agent.deps import AgentDeps
from agent.runtime import run_turn
from tests.agent_tool_runtime import invoke_tool


def test_run_turn_lists_zone_datasets_with_default_tool_registry(workflow_client):
    created = invoke_tool("create_zone_dataset", {
        "well_id": invoke_tool("list_wells", {})["wells"][0]["well_id"],
        "name": "RuntimeZones", "kind": "zonation", "envelope_top_md": 1000.0, "envelope_base_md": 1002.0,
    })
    events = []

    async def push(kind, payload):
        events.append((kind, payload))

    active = get_active_project()
    deps = AgentDeps(active["project_id"], {}, "t-zones", active["project_path"])
    model = TestModel(call_tools=["list_zone_datasets"])
    model.gen_tool_args = lambda _tool: {"well_id": created["well_id"]}
    profile = {"provider_kind": "openrouter", "model": "demo", "api_key": "secret"}
    result = asyncio.run(run_turn(profile, "hello", deps, push, model=model))
    assert '"list_zone_datasets"' in result.output
    assert '"RuntimeZones"' in events[2][1]["content"]
