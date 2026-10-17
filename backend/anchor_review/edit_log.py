"""JSONL logger for anchor edits (opt-in, local)."""

from __future__ import annotations

import json
import os
from datetime import datetime, timezone
from typing import Any, Optional


def log_edit(
    path: str,
    *,
    well_id: Optional[str] = None,
    curve_id: Optional[str] = None,
    anchors_before: Any = None,
    anchors_after: Any = None,
    source: str = "unknown",
    metrics: Optional[dict] = None,
) -> None:
    if not path:
        return
    rec = {
        "ts": datetime.now(timezone.utc).isoformat(),
        "well_id": well_id,
        "curve_id": curve_id,
        "anchors_before": anchors_before,
        "anchors_after": anchors_after,
        "source": source,
        "metrics": metrics or {},
    }
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    with open(path, "a") as f:
        f.write(json.dumps(rec) + "\n")


def default_log_path() -> Optional[str]:
    return os.environ.get("CLASTOS_ANCHOR_LOG")
