from __future__ import annotations

import re

from ontology import resolve_project_id
from ontology.views import inventory_wells
from services.sops import list_sops
from services.user_nodes.capabilities import list_capabilities


def _command_re() -> "re.Pattern[str]":
    # A slash-command is a standalone /token. A /token embedded in a longer
    # path (/Users/..., /data/wells/...) is never a command: the token must
    # end at a word boundary, so backtracking mid-word (/User from /Users)
    # or stopping before a slash is rejected by the trailing lookahead.
    return re.compile(r"(?<!\S)/[A-Za-z0-9_.:-]+(?![A-Za-z0-9_.:/-])")


def extract_slash_command(conn, message: str) -> str:
    text = message.strip()
    if not text:
        return text
    padded = _pad(text)
    for trigger in _triggers(conn):
        if _pad(trigger) in padded:
            return trigger
    match = _command_re().search(text)
    return match.group(0) if match else text


def has_slash_command(text: str) -> bool:
    return _command_re().search(text.strip()) is not None


def _triggers(conn) -> list[str]:
    rows = ["/wells", "/datasets", "/nodes"]
    for sop in list_sops():
        rows.extend(_slash(v) for v in [sop.get("id"), *sop.get("aliases", [])])
    for well in inventory_wells(conn, resolve_project_id(conn)):
        rows.append(f"/well {well['well_name']}")
        for dataset in well.get("datasets", []):
            rows.append(f"/dataset {dataset['name']}")
    rows.extend(f"/node {item['node_id']}" for item in list_capabilities())
    return sorted({row for row in rows if row}, key=len, reverse=True)


def _slash(value) -> str:
    text = str(value or "").strip()
    if not text:
        return ""
    return text if text.startswith("/") else f"/{text}"


def _pad(value: str) -> str:
    return f" {' '.join(value.lower().split())} "
