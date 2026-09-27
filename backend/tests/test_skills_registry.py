from agent.slash_index import command_index
from database.connection import get_db
from services.skills import get_skill, list_skills
from tests.agent_tool_runtime import invoke_tool
from tests.workflow_fixtures import workflow_client  # noqa: F401

EXPECTED_IDS = {
    "db-recon", "db-dedup", "db-reconcile-trees",
    "las-headers", "curve-inventory", "dlis-channels", "tabular-inventory", "document-ocr",
    "scoped-intake",
    "coverage-matrix", "load-manifest", "interp-context",
    "catalog-publish", "load-to-clastos",
}


def test_seed_skills_discovered_with_tracks():
    skills = {item["id"]: item for item in list_skills()}
    assert EXPECTED_IDS <= set(skills)
    tracks = {item["track"] for item in skills.values()}
    assert {"recon", "inventory", "readiness", "handoff"} <= tracks
    for item in skills.values():
        assert item["scope"] == "seed"
        assert item["body"]


def test_skill_frontmatter_parsed():
    skill = get_skill("load-to-clastos")
    assert skill["name"] == "Load into ClastOS"
    assert skill["needs"] == ["load-manifest", "catalog-publish"]
    assert "store_vault_file" in skill["uses_tools"]
    assert skill["next"] == []
    assert get_skill("LOAD-TO-CLASTOS")["id"] == "load-to-clastos"


def test_project_skill_overrides_seed(workflow_client, tmp_path):
    root = tmp_path / "workflow_project" / "Skills"
    root.mkdir()
    root.joinpath("db-recon.skill.md").write_text(
        "---\nname: Project Recon\ntrack: recon\n---\n\n# Custom\n",
        encoding="utf-8",
    )
    skills = {item["id"]: item for item in list_skills()}
    assert skills["db-recon"]["scope"] == "project"
    assert skills["db-recon"]["name"] == "Project Recon"
    assert get_skill("missing-skill") is None


def test_skill_agent_tools(workflow_client):
    names = {item["id"] for item in invoke_tool("list_skills", {})["skills"]}
    assert EXPECTED_IDS <= names
    skill = invoke_tool("get_skill", {"skill_id": "db-recon"})["skill"]
    assert skill["next"] == ["db-dedup", "db-reconcile-trees", "las-headers"]


def test_skill_slash_commands_listed(workflow_client):
    with get_db.locked_connection() as conn:
        triggers = {item["trigger"] for item in command_index(conn)}
    assert "/skill db-recon" in triggers
    assert "/skill load-to-clastos" in triggers
