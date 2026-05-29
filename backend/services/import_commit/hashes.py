from __future__ import annotations

import hashlib
import json
from typing import Any


def structural_hash(columns: list[str]) -> str:
    key = "|".join((column or "").strip().lower() for column in columns)
    return hashlib.sha1(key.encode("utf-8")).hexdigest()


def content_hash(rows: list[dict[str, Any]]) -> str:
    body = json.dumps(rows, sort_keys=True, default=str)
    return hashlib.sha1(body.encode("utf-8")).hexdigest()
