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
    raw = os.getenv("CLASTOS_AGENT_DB_PATH")
    if raw:
        path = Path(raw)
        path.parent.mkdir(parents=True, exist_ok=True)
        return path
    return _base_dir() / "agent_threads.db"


def langgraph_db_path() -> Path:
    raw = os.getenv("CLASTOS_LANGGRAPH_DB_PATH")
    if raw:
        path = Path(raw)
        path.parent.mkdir(parents=True, exist_ok=True)
        return path
    return _base_dir() / "langgraph_checkpoints.db"
