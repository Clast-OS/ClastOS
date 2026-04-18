from pathlib import Path
import os


def profile_path() -> Path:
    raw = os.getenv("CLASTOS_AGENT_PROFILE_PATH")
    if raw:
        path = Path(raw)
        path.parent.mkdir(parents=True, exist_ok=True)
        return path
    base = Path.home() / ".clastos"
    base.mkdir(parents=True, exist_ok=True)
    return base / "agent_profiles.json"
