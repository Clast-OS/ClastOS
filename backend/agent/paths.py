from pathlib import Path
import os


def _base_dir() -> Path:
    base = Path.home() / ".clastos"
    base.mkdir(parents=True, exist_ok=True)
    return base


def profile_path() -> Path:
    raw = os.getenv("CLASTOS_AGENT_PROFILE_PATH")
    if raw:
        path = Path(raw)
        path.parent.mkdir(parents=True, exist_ok=True)
        return path
    return _base_dir() / "agent_profiles.json"


def agent_db_path() -> Path:
    """Location of the agent thread store (SQLite).

    NOTE — two-database split: agent threads/messages/events live HERE,
    outside any project, while well/curve/project data lives in the
    project's DuckDB file. Copying or backing up a project folder does
    NOT carry agent history. Override with CLASTOS_AGENT_DB_PATH to
    relocate (e.g. per-project) — no migration is performed.
    """
    raw = os.getenv("CLASTOS_AGENT_DB_PATH")
    if raw:
        path = Path(raw)
        path.parent.mkdir(parents=True, exist_ok=True)
        return path
    return _base_dir() / "agent_threads.db"
