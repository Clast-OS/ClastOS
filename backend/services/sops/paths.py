from __future__ import annotations

import os
from pathlib import Path

from database.connection_project import get_active_project

SOP_DIRNAME = "UserSOPs"


def _package_dir() -> Path:
    return Path(__file__).resolve().parent


def seed_sops_path() -> Path:
    raw = os.environ.get("CLASTOS_SOP_LIBRARY")
    return Path(raw).expanduser() if raw else _package_dir() / "seed"


def sop_root() -> Path | None:
    project_path = get_active_project().get("project_path")
    return Path(project_path) / SOP_DIRNAME if project_path else None


def library_roots() -> list[tuple[str, Path]]:
    roots: list[tuple[str, Path]] = [("seed", seed_sops_path())]
    project = sop_root()
    if project is not None:
        roots.append(("project", project))
    return roots
