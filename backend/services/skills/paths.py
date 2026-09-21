from __future__ import annotations

import os
from pathlib import Path

from database.connection_project import get_active_project

SKILL_DIRNAME = "Skills"
SKILL_SUFFIX = ".skill.md"


def _package_dir() -> Path:
    return Path(__file__).resolve().parent


def seed_skills_path() -> Path:
    raw = os.environ.get("CLASTOS_SKILL_LIBRARY")
    return Path(raw).expanduser() if raw else _package_dir() / "seed"


def project_skills_path() -> Path | None:
    path = get_active_project().get("project_path")
    return (Path(path) / SKILL_DIRNAME) if path else None


def library_roots() -> list[tuple[str, Path]]:
    roots: list[tuple[str, Path]] = [("seed", seed_skills_path())]
    project = project_skills_path()
    if project is not None:
        roots.append(("project", project))
    return roots
