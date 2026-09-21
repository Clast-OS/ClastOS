import time
import uuid

from pydantic_ai.messages import ModelRequest, ToolCallPart, UserPromptPart
from pydantic_ai.tools import DeferredToolRequests

from agent.approval_store import approval_store
from agent.chat_loop import resume_in_thread, run_in_thread
from agent.runtime_store import thread_store


class _Result:
    def __init__(self, output, history):
        self.output = output
        self._history = history

    def all_messages(self):
        return self._history


def _wait(thread_id: str):
    for _ in range(100):
        thread = thread_store.get(thread_id)
        if thread and (thread.get("_done") or thread.get("_approval_id")):
            return thread
        time.sleep(0.02)
    raise AssertionError(f"Timed out waiting for thread {thread_id}")


def _wait_done(thread_id: str):
    for _ in range(100):
        thread = thread_store.get(thread_id)
        if thread and thread.get("_done"):
            return thread
        time.sleep(0.02)
    raise AssertionError(f"Timed out waiting for thread {thread_id}")


def test_chat_loop_runs_and_resumes_deferred_turn(monkeypatch):
    approval = ToolCallPart("danger", {"name": "a"}, tool_call_id=f"a-{uuid.uuid4()}")
    message_history = [ModelRequest(parts=[UserPromptPart(content="hello")])]
    async def fake_run_turn(_profile, _message, _deps, push, history=None, tools=None):
        assert history == []
        await push("approval_required", {"approval_id": approval.tool_call_id, "name": "danger", "arguments": approval.args})
        return _Result(DeferredToolRequests(approvals=[approval]), message_history)
    async def fake_resume_turn(_profile, _deps, push, approval_id, approved, history, tools=None, model=None):
        assert approval_id == approval.tool_call_id and approved is True and history == message_history
        await push("assistant", {"content": '{"danger":"ok:a"}', "tool_calls": []})
        await push("done", {})
        return _Result('{"danger":"ok:a"}', message_history)
    monkeypatch.setattr("agent.chat_loop.run_turn", fake_run_turn)
    monkeypatch.setattr("agent.chat_loop.resume_turn", fake_resume_turn)
    monkeypatch.setattr("agent.chat_helpers.get_active_project", lambda: {})
    monkeypatch.setattr("agent.chat_loop.get_profile", lambda _profile_id: {"id": "p-1"})
    thread_id = f"t-{uuid.uuid4()}"
    run_in_thread({"id": "p-1"}, thread_id, "hello")
    thread = _wait(thread_id)
    assert approval_store.get_thread_id(approval.tool_call_id) == thread_id
    approval_store.remove(approval.tool_call_id)
    thread.pop("_profile", None)
    assert approval_store.get_thread_id(approval.tool_call_id) == thread_id
    resume_in_thread(thread_id, True)
    thread = _wait_done(thread_id)
    assert [event["kind"] for event in thread["events"]] == ["user", "approval_required", "assistant", "done"]
    assert [item["role"] for item in thread["messages"]] == ["user", "assistant"]
    assert thread.get("_approval_id") is None
    thread_store.delete_thread(thread_id)


def test_chat_loop_accepts_direct_action_turn(monkeypatch):
    async def fake_run_turn(_profile, _message, _deps, push, history=None, tools=None):
        assert history == []
        await push("assistant", {"content": "Prepared RHOB histogram for 1 well.", "tool_calls": []})
        await push("done", {})
        return None

    monkeypatch.setattr("agent.chat_loop.run_turn", fake_run_turn)
    monkeypatch.setattr("agent.chat_helpers.get_active_project", lambda: {})
    thread_id = f"t-{uuid.uuid4()}"

    run_in_thread({"id": "p-1"}, thread_id, "create a rhob histogram fro well L05-07")

    thread = _wait_done(thread_id)
    assert [event["kind"] for event in thread["events"]] == ["user", "assistant", "done"]
    assert thread.get("_approval_id") is None
    assert [item["role"] for item in thread["messages"]] == ["user", "assistant"]
    thread_store.delete_thread(thread_id)
