import asyncio

from pydantic_ai import RunContext, Tool
from pydantic_ai.models.test import TestModel

from agent.deps import AgentDeps
from agent.runtime import resume_turn, run_turn


async def danger(ctx: RunContext[AgentDeps], name: str) -> str:
    return f"ok:{name}"


def test_run_turn_pauses_for_approval_and_resumes():
    first_events = []

    async def first_push(kind, payload):
        first_events.append((kind, payload))

    deps = AgentDeps(project_id=None, user={}, thread_id="t-2", active_project_path=None)
    profile = {"provider_kind": "openrouter", "model": "demo", "api_key": "secret"}
    tool = Tool(danger, requires_approval=True)
    first = asyncio.run(run_turn(profile, "hello", deps, first_push, tools=[tool], model=TestModel(call_tools=["danger"])))
    approval_id = first.output.approvals[0].tool_call_id
    assert [kind for kind, _ in first_events] == ["tool", "approval_required", "assistant"]
    assert first_events[0][1]["status"] == "started"
    assert "needs approval" in first_events[2][1]["content"]
    second_events = []

    async def second_push(kind, payload):
        second_events.append((kind, payload))

    asyncio.run(resume_turn(
        profile, deps, second_push, approval_id=approval_id, approved=True,
        history=first.all_messages(), tools=[tool], model=TestModel(call_tools=["danger"]),
    ))
    assert [kind for kind, _ in second_events] == ["tool", "tool", "assistant", "done"]
    assert second_events[0][1]["status"] == "started"
    assert second_events[1][1]["status"] == "completed"
    assert second_events[2][1]["content"] == '{"danger":"ok:a"}'


def test_resume_turn_uses_non_empty_provider_prompt(monkeypatch):
    prompts = []

    class Result:
        output = "ok"

        def all_messages(self):
            return []

    class AgentSpy:
        async def run(self, user_prompt, **kwargs):
            prompts.append(user_prompt)
            assert kwargs["deferred_tool_results"].approvals == {"approval-1": True}
            return Result()

    async def push(_kind, _payload):
        return None

    monkeypatch.setattr("agent.runtime.build_agent", lambda *_args, **_kwargs: AgentSpy())
    deps = AgentDeps(project_id=None, user={}, thread_id="t-approval", active_project_path=None)
    profile = {"provider_kind": "ollama", "model": "gemma4:e2b-it-q4_K_M"}
    asyncio.run(resume_turn(profile, deps, push, approval_id="approval-1", approved=True, history=[]))
    assert prompts == ["Complete the approved tool call and summarize only the tool result."]
