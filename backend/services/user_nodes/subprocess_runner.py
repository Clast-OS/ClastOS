from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path
from typing import Any

WORKER = Path(__file__).with_name("worker.py")


def run_python(
    python_path: str,
    entry: str,
    payload: dict[str, Any],
    timeout_seconds: float,
) -> dict[str, Any]:
    proc = subprocess.run(
        [sys.executable, str(WORKER), python_path, entry],
        input=json.dumps(payload),
        text=True,
        capture_output=True,
        timeout=timeout_seconds,
        cwd=str(Path(python_path).parent),
        check=False,
    )
    if proc.stdout.strip():
        return json.loads(proc.stdout)
    return {"status": "error", "traceback": proc.stderr or "User node produced no output."}
