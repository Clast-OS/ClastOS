import json
import time

from tests.workflow_fixtures import workflow_client  # noqa: F401


def test_agent_command_index_lists_project_commands(workflow_client, tmp_path):
    root = tmp_path / "workflow_project" / "UserSOPs"
    root.mkdir()
    root.joinpath("VShale_for_CRAIGS.sop.json").write_text(json.dumps({
        "id": "VShale_for_CRAIGS",
        "aliases": ["/vshale craigs"],
        "intent": "calculate_volume_of_shale",
        "allowed_nodes": ["built_in:vshale"],
    }))

    response = workflow_client.get("/agent/commands")

    assert response.status_code == 200
    triggers = {item["trigger"] for item in response.json()["commands"]}
    assert {"/wells", "/datasets", "/VShale_for_CRAIGS", "/well A-1"} <= triggers


def test_agent_command_dispatch_returns_natural_result(workflow_client):
    response = workflow_client.post("/agent/commands/dispatch", json={
        "profile_id": "slash-profile",
        "message": "/wells",
    })

    assert response.status_code == 200
    thread_id = response.json()["thread_id"]
    thread = _wait_for_thread(workflow_client, thread_id)
    assistants = [m["content"] for m in thread["messages"] if m["role"] == "assistant"]
    assert assistants == ["I found 2 wells: A-1, B-1."]
    tools = [e["payload"]["name"] for e in thread["events"] if e["kind"] == "tool"]
    assert tools == ["list_wells"]


def _wait_for_thread(client, thread_id: str) -> dict:
    for _ in range(40):
        thread = client.get(f"/agent/threads/{thread_id}").json()
        if any(event["kind"] == "done" for event in thread["events"]):
            return thread
        time.sleep(0.05)
    raise AssertionError("slash command thread did not finish")
