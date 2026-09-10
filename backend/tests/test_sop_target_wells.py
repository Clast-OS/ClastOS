import json

from database.connection import get_db
from agent.runtime_store import thread_store
from services.sops import execute_sop_plan, preview_sop_plan
from tests.agent_tool_runtime import invoke_tool
from tests.workflow_fixtures import workflow_client  # noqa: F401


def test_sop_preview_and_execute_honor_target_well(workflow_client, tmp_path):
    _write_builtin_sop(tmp_path)
    with get_db.locked_connection() as conn:
        well_id = _well_id(conn, "A-1")
        preview = preview_sop_plan(conn, "/builtin", ["a-1"])
        result = execute_sop_plan(conn, "/builtin", False, ["A-1"])

    assert preview["status"] == "ready"
    assert _scope_keys(preview) == [f"{well_id}:full"]
    assert [row["scope_key"] for row in result["results"]] == [f"{well_id}:full"]
    assert result["persisted_outputs"] == []


def test_sop_preview_blocks_unknown_target_well(workflow_client, tmp_path):
    _write_builtin_sop(tmp_path)
    with get_db.locked_connection() as conn:
        preview = preview_sop_plan(conn, "/builtin", ["MISSING"])

    assert preview["status"] == "blocked"
    assert "Well 'MISSING' was not found in the active project." in preview["blockers"]


def test_sop_tool_infers_target_well_from_user_prompt(workflow_client, tmp_path):
    _write_builtin_sop(tmp_path)
    thread_store.create("profile", "test-execute_sop_plan")
    thread_store.append_message("test-execute_sop_plan", {
        "role": "user",
        "content": "run /builtin for well A-1",
    })
    with get_db.locked_connection() as conn:
        well_id = _well_id(conn, "A-1")

    result = invoke_tool("execute_sop_plan", {"command": "/builtin", "write_enabled": False})

    assert [row["scope_key"] for row in result["results"]] == [f"{well_id}:full"]


def _write_builtin_sop(tmp_path):
    root = tmp_path / "workflow_project" / "UserSOPs"
    root.mkdir()
    root.joinpath("builtin.sop.json").write_text(json.dumps({
        "id": "builtin",
        "aliases": ["/builtin"],
        "allowed_nodes": ["built_in:vshale"],
        "parameter_policy": {"endpoint_policy": "min_max_per_zone"},
    }))


def _well_id(conn, name: str) -> str:
    row = conn.execute("SELECT well_id FROM wells WHERE well_name = ?", [name]).fetchone()
    return row[0]


def _scope_keys(preview: dict) -> list[str]:
    return [
        scope["scope_key"]
        for step in preview["steps"]
        for scope in step["scopes"]
    ]
