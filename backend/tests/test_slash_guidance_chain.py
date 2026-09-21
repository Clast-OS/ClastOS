import agent.slash_loop as slash_loop
from tests.workflow_fixtures import workflow_client  # noqa: F401


def test_guidance_steps_extracted():
    result = {"tool_name": "execute_sop_plan", "tool_result": {
        "results": [
            {"node_id": "skill:db-recon", "result": {"status": "guidance", "skill_id": "db-recon"}},
            {"node_id": "built_in:vshale", "scope_key": "w:all", "result": {"status": "done"}},
        ],
    }}
    guides = slash_loop._guidance_steps(result)
    assert [g["skill_id"] for g in guides] == ["db-recon"]
    assert slash_loop._guidance_steps({"tool_name": "list_wells"}) == []


def test_slash_guidance_chains_into_chat_loop(workflow_client, monkeypatch):
    from agent import chat_loop
    from agent import store

    calls = []

    def fake_run_async(thread_id, profile, message, approved, tools=None):
        calls.append({"thread_id": thread_id, "message": message, "approved": approved, "tools": tools})

    monkeypatch.setattr(chat_loop, "_run_async", fake_run_async)
    monkeypatch.setattr(store, "get_profile", lambda profile_id: {"id": profile_id, "name": "test"})
    result = {"tool_name": "execute_sop_plan", "tool_result": {
        "results": [{"node_id": "skill:db-recon", "result": {"status": "guidance", "skill_id": "db-recon"}}],
    }}
    slash_loop._continue_guidance("profile-1", "thread-1", "/big-intake", result)
    assert len(calls) == 1
    assert "get_skill db-recon" in calls[0]["message"]
    assert calls[0]["approved"] is None
    names = {tool.name for tool in calls[0]["tools"]}
    assert {
        "get_skill", "start_archive_recon", "wait_recon_status",
        "get_recon_status", "scan_archive", "hash_archive_files",
        "sweep_las_headers", "inventory_dlis_holdings", "resolve_columns",
        "list_wells", "get_coverage_matrix",
    } <= names
    assert "execute_sop_plan" not in names  # no SOP re-trigger loop


def test_intake_params_grounded_in_follow_up(workflow_client, monkeypatch):
    from agent import chat_loop
    from agent import store

    calls = []

    def fake_run_async(thread_id, profile, message, approved, tools=None):
        calls.append({"message": message})

    monkeypatch.setattr(chat_loop, "_run_async", fake_run_async)
    monkeypatch.setattr(store, "get_profile", lambda profile_id: {"id": profile_id})
    result = {"tool_name": "execute_sop_plan", "tool_result": {
        "results": [{"node_id": "skill:db-recon", "result": {"status": "guidance", "skill_id": "db-recon"}}],
    }}
    slash_loop._continue_guidance(
        "p", "t",
        "/big-intake — archive at /data/Well_logs, wells: 15_9-F-11 B, 15_9-F-12.",
        result,
    )
    assert "Archive root: /data/Well_logs." in calls[0]["message"]
    assert "Wells: 15_9-F-11 B, 15_9-F-12." in calls[0]["message"]
    # /data/Well_logs does not exist: no session starts, model is told to start it.
    assert "get_skill db-recon" in calls[0]["message"]


def test_continue_starts_recon_session(workflow_client, tmp_path, monkeypatch):
    from agent import chat_loop
    from agent import store

    calls = []

    def fake_run_async(thread_id, profile, message, approved, tools=None):
        calls.append({"message": message, "tools": tools})

    monkeypatch.setattr(chat_loop, "_run_async", fake_run_async)
    monkeypatch.setattr(store, "get_profile", lambda profile_id: {"id": profile_id})
    root = tmp_path / "archive"
    root.mkdir()
    (root / "a.las").write_text("~VERSION INFORMATION\n")
    result = {"tool_name": "execute_sop_plan", "tool_result": {
        "results": [
            {"node_id": f"skill:{sid}", "result": {"status": "guidance", "skill_id": sid}}
            for sid in ("db-recon", "db-dedup", "las-headers", "curve-inventory",
                        "coverage-matrix", "load-manifest", "catalog-publish",
                        "load-to-clastos")
        ],
    }}
    slash_loop._continue_guidance("p", "t", f"/big-intake — archive at {root}, wells: all.", result)
    assert len(calls) == 1
    message = calls[0]["message"]
    assert "db-recon, db-dedup, las-headers" in message
    assert "do not scan, hash, or sweep again" in message
    assert "wait_recon_status" in message
    assert "Never end silently" in message
    names = {tool.name for tool in calls[0]["tools"]}
    assert "wait_recon_status" in names and "commit_log" in names


def test_continue_without_root_falls_back(workflow_client, monkeypatch):
    from agent import chat_loop
    from agent import store

    calls = []

    def fake_run_async(thread_id, profile, message, approved, tools=None):
        calls.append({"message": message})

    monkeypatch.setattr(chat_loop, "_run_async", fake_run_async)
    monkeypatch.setattr(store, "get_profile", lambda profile_id: {"id": profile_id})
    result = {"tool_name": "execute_sop_plan", "tool_result": {
        "results": [{"node_id": "skill:db-recon", "result": {"status": "guidance", "skill_id": "db-recon"}}],
    }}
    slash_loop._continue_guidance("p", "t", "/big-intake", result)
    assert "get_skill db-recon" in calls[0]["message"]
    assert "session" not in calls[0]["message"]


def test_extract_intake_params_defaults():
    assert slash_loop._extract_intake_params("/big-intake") == {"root": "", "wells": ""}


def test_slash_without_guidance_does_not_chain(workflow_client, monkeypatch):
    from agent import chat_loop

    calls = []
    monkeypatch.setattr(chat_loop, "_run_async", lambda *args: calls.append(args))
    slash_loop._continue_guidance("p", "t", "/wells", {"tool_name": "list_wells", "tool_result": {}})
    assert calls == []


INTAKE_STAGES = (
    "db-recon", "db-dedup", "las-headers", "curve-inventory",
    "coverage-matrix", "load-manifest", "catalog-publish", "load-to-clastos",
)


def _intake_result():
    return {"tool_name": "execute_sop_plan", "tool_result": {
        "results": [
            {"node_id": f"skill:{sid}", "result": {"status": "guidance", "skill_id": sid}}
            for sid in INTAKE_STAGES
        ],
    }}


def test_every_seed_stage_tool_is_in_chained_turn(workflow_client, monkeypatch):
    """Regression: the /big-intake stall — the chained turn must be able to act on every stage."""
    from agent import store
    from services.skills import list_skills

    calls = []

    def capture(thread_id, profile, message, approved, tools=None):
        calls.append({"message": message, "tools": tools})

    monkeypatch.setattr("agent.chat_loop._run_async", capture)
    monkeypatch.setattr(store, "get_profile", lambda profile_id: {"id": profile_id})
    slash_loop._continue_guidance("p", "t", "/big-intake", _intake_result())
    names = {tool.name for tool in calls[0]["tools"]}
    for skill in list_skills():
        for tool_name in skill.get("uses_tools") or []:
            assert tool_name in names, f"stage {skill['id']} needs {tool_name} but the chained turn does not carry it"
