import json

from database.connection import get_db
from services.sops import execute_sop_plan, preview_sop_plan, resolve_sop
from tests.workflow_fixtures import workflow_client  # noqa: F401


def test_seed_steering_sop_previews_ordered_skill_steps(workflow_client):
    assert resolve_sop("/new-field-intake")["id"] == "new-field-intake"
    with get_db.locked_connection() as conn:
        preview = preview_sop_plan(conn, "/new-field-intake", ["A-1"])
    assert preview["status"] == "ready"
    kinds = [step["kind"] for step in preview["steps"]]
    assert kinds and set(kinds) == {"skill"}
    ids = [step["node_id"] for step in preview["steps"]]
    assert ids[0] == "skill:db-recon"
    assert ids[-1] == "skill:load-to-clastos"
    first = preview["steps"][0]
    assert first["skip_when"] and first["next"] == ["db-dedup", "db-reconcile-trees", "las-headers"]


def test_sop_unknown_skill_blocked(workflow_client, tmp_path):
    _write_md(tmp_path, "bad", ["no-such-skill"])
    with get_db.locked_connection() as conn:
        preview = preview_sop_plan(conn, "/bad")
    assert preview["status"] == "blocked"
    assert any("no-such-skill" in item for item in preview["blockers"])


def test_sop_missing_skill_need_blocked(workflow_client, tmp_path):
    _write_md(tmp_path, "lonely", ["coverage-matrix"])
    with get_db.locked_connection() as conn:
        preview = preview_sop_plan(conn, "/lonely")
    assert preview["status"] == "blocked"
    assert any("needs 'curve-inventory'" in item for item in preview["blockers"])


def test_sop_misordered_skills_blocked(workflow_client, tmp_path):
    _write_md(tmp_path, "mixed", ["curve-inventory", "las-headers", "db-recon"])
    with get_db.locked_connection() as conn:
        preview = preview_sop_plan(conn, "/mixed")
    assert preview["status"] == "blocked"
    assert any("must come first" in item for item in preview["blockers"])


def test_sop_execute_returns_skill_guidance(workflow_client, tmp_path):
    _write_md(tmp_path, "quick", ["db-recon", "db-dedup"])
    with get_db.locked_connection() as conn:
        result = execute_sop_plan(conn, "/quick", True, ["A-1"])
    assert result["status"] == "done"
    assert [row["node_id"] for row in result["results"]] == ["skill:db-recon", "skill:db-dedup"]
    assert all(row["result"]["status"] == "guidance" for row in result["results"])
    assert result["persisted_outputs"] == []


def test_sop_mixed_skills_and_builtin_executes_both(workflow_client, tmp_path):
    root = tmp_path / "workflow_project" / "UserSOPs"
    root.mkdir()
    root.joinpath("mix.sop.json").write_text(json.dumps({
        "id": "mix",
        "aliases": ["/mix"],
        "allowed_nodes": ["built_in:vshale"],
        "allowed_skills": ["db-recon", "db-dedup"],
    }))
    with get_db.locked_connection() as conn:
        result = execute_sop_plan(conn, "/mix")
    assert result["status"] == "done"
    ids = [row["node_id"] for row in result["results"]]
    assert ids[:2] == ["built_in:vshale", "built_in:vshale"]
    assert ids[2:] == ["skill:db-recon", "skill:db-dedup"]
    assert result["persisted_outputs"][0]["curve_name"] == "VSH_GR"


def test_sop_json_wins_over_md_same_id(workflow_client, tmp_path):
    root = tmp_path / "workflow_project" / "UserSOPs"
    root.mkdir()
    root.joinpath("dupe.sop.json").write_text(json.dumps({"id": "dupe", "intent": "from_json"}))
    root.joinpath("dupe.sop.md").write_text("---\nid: dupe\nintent: from_md\n---\n\n# Notes\n")
    assert resolve_sop("/dupe")["intent"] == "from_json"


def test_project_sop_overrides_seed(workflow_client, tmp_path):
    root = tmp_path / "workflow_project" / "UserSOPs"
    root.mkdir()
    root.joinpath("new-field-intake.sop.md").write_text(
        "---\nid: new-field-intake\nintent: custom_intake\nallowed_skills: [db-recon]\n---\n\n# Custom\n"
    )
    sop = resolve_sop("/new-field-intake")
    assert sop["intent"] == "custom_intake"
    assert sop["allowed_skills"] == ["db-recon"]


def _write_md(tmp_path, sop_id: str, skills: list[str]) -> None:
    root = tmp_path / "workflow_project" / "UserSOPs"
    root.mkdir()
    body = "---\nid: %s\nintent: test\nallowed_skills: [%s]\n---\n\n# Test\n" % (sop_id, ", ".join(skills))
    root.joinpath(f"{sop_id}.sop.md").write_text(body)
