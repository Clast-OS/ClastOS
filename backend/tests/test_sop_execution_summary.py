from agent.sop_execution_summary import execution_summary_from_payload


def _guidance_payload(ids=("db-recon", "db-dedup")):
    return {
        "status": "done",
        "results": [
            {"node_id": f"skill:{skill}", "result": {"status": "guidance", "skill_id": skill, "name": skill}}
            for skill in ids
        ],
        "persisted_outputs": [],
    }


def test_guidance_only_summary_is_runbook_not_done():
    text = execution_summary_from_payload(_guidance_payload())
    assert "runbook" in text
    assert "db-recon" in text and "db-dedup" in text
    assert "saved 0 curves" not in text
    assert "execution scopes" not in text
    assert "get_skill db-recon" in text


def test_mixed_summary_reports_scopes_and_runbook():
    payload = _guidance_payload(("db-recon",))
    payload["results"].append({"node_id": "built_in:vshale", "scope_key": "w:all", "result": {"status": "done"}})
    text = execution_summary_from_payload(payload)
    assert "1 execution scope" in text
    assert "runbook" in text and "db-recon" in text


def test_blocked_summary_unchanged():
    text = execution_summary_from_payload({"status": "blocked", "preview": {"blockers": ["missing X"]}})
    assert "blocked" in text and "missing X" in text
