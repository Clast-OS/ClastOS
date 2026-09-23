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
    assert "db-recon" in calls[0]["message"]
    assert calls[0]["approved"] is None
    names = {tool.name for tool in calls[0]["tools"]}
    # Per-stage chain: the db-recon turn carries recon tools, not the whole stage kit.
    assert {"get_skill", "scan_archive", "wait_recon_status", "get_recon_status"} <= names
    assert "commit_log" not in names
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


def test_continue_starts_recon_session_and_reports_survey(workflow_client, tmp_path, monkeypatch):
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
    slash_loop.thread_store.create("p", "t")
    result = {"tool_name": "execute_sop_plan", "tool_result": {
        "results": [
            {"node_id": f"skill:{sid}", "result": {"status": "guidance", "skill_id": sid}}
            for sid in ("db-recon", "db-dedup", "las-headers", "curve-inventory",
                        "coverage-matrix", "load-manifest", "catalog-publish",
                        "load-to-clastos")
        ],
    }}
    slash_loop._continue_guidance("p", "t", f"/big-intake — archive at {root}, wells: all.", result)
    # 8 stages − 3 survey-covered = 5 model turns; the survey report is posted
    # deterministically, so db-recon/db-dedup/las-headers never hit the model.
    assert len(calls) == 5
    events = slash_loop.thread_store.get("t")["events"]
    assistant_text = " ".join(
        e["payload"].get("content", "") for e in events if e["kind"] == "assistant"
    )
    assert "Archive survey complete" in assistant_text
    assert "Per-well LAS and DLIS holdings" in assistant_text
    first = calls[0]["message"]
    assert "curve-inventory" in first
    assert "get_skill db-recon" not in first  # covered stages are not delegated
    # Each stage turn carries only that stage's tools.
    curve_names = {tool.name for tool in calls[0]["tools"]}
    assert {"read_curve_data", "resolve_columns", "get_skill"} <= curve_names
    assert "commit_log" not in curve_names
    assert "scan_archive" not in curve_names  # stage-local toolsets, not the mega-turn
    load = calls[4]
    assert "load-to-clastos" in load["message"]
    assert "needs the user's approval" in load["message"]
    names = {tool.name for tool in load["tools"]}
    assert {"commit_log", "store_vault_file", "get_skill"} <= names


def test_survey_report_renders_per_well_holdings():
    report = slash_loop._survey_report({
        "root": "/data/Well_logs", "total_files": 2043, "total_bytes": 1.5e9,
        "las_swept": 1987, "las_errors": 3, "duplicate_groups": 4,
        "wells": [{
            "well": "15/9-F-11 B", "n_las": 214, "n_dlis": 6,
            "families": ["GAMMA", "RESISTIVITY"], "depth_from": 2591.5, "depth_to": 4211.0,
        }],
    })
    assert "- 15/9-F-11 B — LAS 214, DLIS 6" in report
    assert "depths 2591.5-4211" in report
    assert "GAMMA, RESISTIVITY" in report
    assert "2043" in report and "1.50 GB" in report


def test_survey_failure_stops_the_chain(workflow_client, tmp_path, monkeypatch):
    from agent import chat_loop
    from agent import store
    from services.archive_intake import recon as recon_mod

    calls = []

    def fake_run_async(thread_id, profile, message, approved, tools=None):
        calls.append({"message": message})

    monkeypatch.setattr(chat_loop, "_run_async", fake_run_async)
    monkeypatch.setattr(store, "get_profile", lambda profile_id: {"id": profile_id})
    root = tmp_path / "archive"
    root.mkdir()
    (root / "a.las").write_text("~VERSION INFORMATION\n")
    slash_loop.thread_store.create("p", "t")
    session = recon_mod.start_recon(str(root), wells="")
    monkeypatch.setattr(recon_mod, "wait_recon_status", lambda *a, **k: {"phase": "failed hashing", "summary": None})
    recon_mod._sessions[session["session_id"]]["done"] = True  # release the real thread
    result = {"tool_name": "execute_sop_plan", "tool_result": {
        "results": [
            {"node_id": f"skill:{sid}", "result": {"status": "guidance", "skill_id": sid}}
            for sid in ("db-recon", "db-dedup", "las-headers")
        ],
    }}
    slash_loop._continue_guidance("p", "t", f"/big-intake — archive at {root}, wells: all.", result)
    assert calls == []  # no stage turn runs after a failed survey
    events = slash_loop.thread_store.get("t")["events"]
    assistant_payloads = [e["payload"].get("content", "") for e in events if e["kind"] == "assistant"]
    assert any("failed" in text for text in assistant_payloads)


def test_stage_chain_stops_on_error_event(workflow_client, monkeypatch):
    from agent import chat_loop
    from agent import store

    calls = []

    def fake_run_async(thread_id, profile, message, approved, tools=None):
        calls.append({"message": message})
        slash_loop.thread_store.event(thread_id, "error", {"message": "boom"})

    monkeypatch.setattr(chat_loop, "_run_async", fake_run_async)
    monkeypatch.setattr(store, "get_profile", lambda profile_id: {"id": profile_id})
    result = {"tool_name": "execute_sop_plan", "tool_result": {
        "results": [
            {"node_id": f"skill:{sid}", "result": {"status": "guidance", "skill_id": sid}}
            for sid in ("db-recon", "db-dedup", "las-headers")
        ],
    }}
    slash_loop.thread_store.create("p", "t")
    slash_loop._continue_guidance("p", "t", "/big-intake", result)
    assert len(calls) == 1  # error in stage 1: stages 2+ never run
    assert "db-recon" in calls[0]["message"]


def test_stage_chain_stops_on_approval(workflow_client, monkeypatch):
    from agent import chat_loop
    from agent import store

    calls = []

    def fake_run_async(thread_id, profile, message, approved, tools=None):
        calls.append({"message": message})
        slash_loop.thread_store.event(thread_id, "approval_required", {"approval_id": "a1"})

    monkeypatch.setattr(chat_loop, "_run_async", fake_run_async)
    monkeypatch.setattr(store, "get_profile", lambda profile_id: {"id": profile_id})
    result = {"tool_name": "execute_sop_plan", "tool_result": {
        "results": [
            {"node_id": f"skill:{sid}", "result": {"status": "guidance", "skill_id": sid}}
            for sid in ("db-recon", "load-to-clastos")
        ],
    }}
    slash_loop.thread_store.create("p", "t")
    slash_loop._continue_guidance("p", "t", "/big-intake", result)
    assert len(calls) == 1  # approval pauses the chain for the user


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
    monkeypatch.setattr(chat_loop, "_run_async", lambda *args, **kwargs: calls.append(args))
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


def test_every_seed_stage_tool_reaches_its_own_stage_turn(workflow_client, monkeypatch):
    """Regression: the /big-intake stall — each stage's uses_tools must be in that stage's turn."""
    from agent import store
    from services.skills import list_skills

    calls = []

    def capture(thread_id, profile, message, approved, tools=None):
        calls.append({"message": message, "tools": tools})

    monkeypatch.setattr("agent.chat_loop._run_async", capture)
    monkeypatch.setattr(store, "get_profile", lambda profile_id: {"id": profile_id})
    slash_loop._continue_guidance("p", "t", "/big-intake", _intake_result())
    assert len(calls) == len(INTAKE_STAGES)
    skills_by_id = {skill["id"]: skill for skill in list_skills()}
    for index, stage_id in enumerate(INTAKE_STAGES):
        skill = skills_by_id.get(stage_id)
        if skill is None:
            continue
        names = {tool.name for tool in calls[index]["tools"]}
        for tool_name in skill.get("uses_tools") or []:
            assert tool_name in names, (
                f"stage {stage_id} needs {tool_name} but its turn does not carry it"
            )
