import asyncio

from database.connection_project import get_active_project
from pydantic_ai.models.test import TestModel
from tests.workflow_fixtures import workflow_client  # noqa: F401

from agent.deps import AgentDeps
from agent.runtime import run_turn


def test_run_turn_lists_wells_with_default_tool_registry(workflow_client):
    events = []

    async def push(kind, payload):
        events.append((kind, payload))

    active = get_active_project()
    deps = AgentDeps(active["project_id"], {}, "t-inventory", active["project_path"])
    profile = {"provider_kind": "openrouter", "model": "demo", "api_key": "secret"}
    result = asyncio.run(run_turn(profile, "hello", deps, push, model=TestModel(call_tools=["list_wells"])))
    assert '"list_wells"' in result.output
    assert events[2][1]["content"].startswith("Current project has 2 active wells: A-1, B-1.")
    assert [kind for kind, _ in events] == ["tool", "tool", "assistant", "done"]
