from __future__ import annotations

from pydantic import BaseModel
from pydantic_ai import RunContext
from pydantic_ai.exceptions import ModelRetry

from agent.deps import AgentDeps
from services.skills import get_skill, list_skills

from ._common import tool


class SkillIdInput(BaseModel):
    skill_id: str


async def list_skills_tool(_ctx: RunContext[AgentDeps]) -> dict:
    """List database-investigation skills: id, track, when to use or skip, and follow-ups."""
    return {"skills": [
        {key: item[key] for key in ("id", "name", "track", "needs", "skip_when", "next", "scope")}
        for item in list_skills()
    ]}


async def get_skill_tool(_ctx: RunContext[AgentDeps], params: SkillIdInput) -> dict:
    """Read one skill playbook by id before following it."""
    skill_id = params.get("skill_id") if isinstance(params, dict) else params.skill_id
    skill = get_skill(skill_id)
    if skill is None:
        raise ModelRetry(f"Skill {skill_id!r} was not found. Call list_skills first.")
    return {"skill": skill}


def get_skill_tools() -> list:
    return [tool(list_skills_tool, name="list_skills"), tool(get_skill_tool, name="get_skill")]
