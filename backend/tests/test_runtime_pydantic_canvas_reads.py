import asyncio
import uuid

from database.connection_project import get_active_project
from pydantic_ai.models.test import TestModel
from tests.workflow_fixtures import workflow_client  # noqa: F401

from agent.deps import AgentDeps
from agent.runtime import run_turn
from tests.agent_tool_runtime import invoke_tool


def test_run_turn_lists_canvases_with_default_tool_registry(workflow_client):
    invoke_tool("create_canvas", {"canvas_id": str(uuid.uuid4()), "name": "Runtime Canvas", "canvas_json": {"nodes": [], "edges": []}})
    events = []

    async def push(kind, payload):
        events.append((kind, payload))

    active = get_active_project()
    deps = AgentDeps(active["project_id"], {}, "t-canvas", active["project_path"])
    profile = {"provider_kind": "openrouter", "model": "demo", "api_key": "secret"}
    result = asyncio.run(run_turn(profile, "hello", deps, push, model=TestModel(call_tools=["list_canvases"])))
    assert '"list_canvases"' in result.output
    assert '"Runtime Canvas"' in events[2][1]["content"]
