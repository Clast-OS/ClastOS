"""Background archive reconnaissance sessions.

One tool call starts the survey; the agent polls status. The worker walks
the tree, hashes data files (sampled over threshold, md5 cache), sweeps
LAS headers, and groups DLIS by folder/filename — then writes a compact
per-well summary. Outputs stay small no matter the archive size; nothing
here pages file rows through the model.
"""
from __future__ import annotations

import json
import logging
import threading
import time
import uuid
from pathlib import Path

from database.connection import get_db
from services.archive_intake.las_sweep import sweep_las_headlines
from services.archive_intake.scan import hash_files, resolve_root, scan_archive
from services.curve_family import resolve_family
from services.inventory_catalog import persist_duplicates, persist_scan
from services.inventory_catalog import persist_probe
from services.semantic_catalog import persist_named_semantics

logger = logging.getLogger(__name__)

# Seed stages the background survey fully covers: LAS holdings, duplicate
# groups, and LAS headers all come out of one walk of the archive tree.
SURVEY_COVERED_STAGES = ("db-recon", "db-dedup", "las-headers")


def stages_covered_by_survey(stage_ids: list[str]) -> list[str]:
    """Prefix of the runbook the background survey already satisfies."""
    covered: list[str] = []
    for stage in stage_ids:
        if stage not in SURVEY_COVERED_STAGES:
            break
        covered.append(stage)
    return covered

DATA_EXTS = {"las", "dlis", "lis", "asc", "csv", "xlsx", "xls"}
LAS_EXTS = {"las"}

_sessions: dict[str, dict] = {}
_lock = threading.Lock()


def start_recon(root: str, wells: str = "") -> dict:
    resolved = resolve_root(root)
    with _lock:
        for session in _sessions.values():
            if session["root"] == str(resolved) and not session["done"]:
                return {"session_id": session["session_id"], "root": str(resolved),
                        "status": "already_running"}
        session_id = uuid.uuid4().hex[:12]
        _sessions[session_id] = {
            "session_id": session_id, "root": str(resolved), "wells": wells,
            "phase": "queued", "started_at": time.time(), "done": False,
        }
    thread = threading.Thread(target=_run, args=(session_id,), daemon=True)
    thread.start()
    return {"session_id": session_id, "root": str(resolved), "status": "started"}


def recon_status(session_id: str) -> dict:
    with _lock:
        session = _sessions.get(session_id)
    if session is None:
        loaded = _read_summary(session_id)
        if loaded is None:
            raise ValueError(f"Unknown recon session: {session_id}.")
        return loaded
    if session["done"]:
        return _read_summary(session["session_id"]) or {**session, "summary": None}
    return {key: session[key] for key in ("session_id", "root", "phase", "started_at") if key in session}


def wait_recon_status(session_id: str, timeout_seconds: int = 180) -> dict:
    """Block (server-side poll) until the survey finishes or the timeout hits.

    One call replaces a polling loop the model cannot sustain: the turn
    resumes with the per-well summary already in hand.
    """
    deadline = time.time() + max(1, min(timeout_seconds, 600))
    status = recon_status(session_id)
    while status.get("summary") is None and "failed" not in str(status.get("phase", "")):
        if time.time() >= deadline:
            return {**status, "timed_out": True}
        time.sleep(2.0)
        status = recon_status(session_id)
    return status


def _run(session_id: str) -> None:
    try:
        with _lock:
            session = _sessions[session_id]
            session["phase"] = "scanning"
        summary = _survey(session["root"], session_id, _phase)
        # Persist before flipping done: a status or re-start racing the tail
        # of a fast survey must never see done with no summary on disk.
        _write_summary(session_id, {**_public(session), "summary": summary})
        with _lock:
            session["phase"] = "done"
            session["done"] = True
    except Exception as exc:
        logger.warning("Recon session %s failed", session_id, exc_info=True)
        with _lock:
            session = _sessions.get(session_id, {})
            session["phase"] = f"failed: {exc}"
            session["done"] = True
        _write_summary(session_id, {**_public(session), "summary": None})


def _phase(session_id: str, phase: str) -> None:
    with _lock:
        if session_id in _sessions:
            _sessions[session_id]["phase"] = phase


def _public(session: dict) -> dict:
    return {key: session.get(key) for key in ("session_id", "root", "wells", "phase", "started_at")}


def _survey(root: str, session_id: str, phase) -> dict:
    scan = scan_archive(root, limit=100000)
    files = scan["files"]
    with get_db.locked_connection() as conn:
        catalog_result = persist_scan(conn, root, files, complete=scan["next_cursor"] is None)
    data_files = [row["path"] for row in files if row["ext"] in DATA_EXTS]
    phase(session_id, f"hashing {len(data_files)} data files")
    # Survey-grade dedup: full MD5 under 5MB, head/tail sample above.
    digests = hash_files(root, data_files, sample_threshold_mb=5.0)["files"]
    by_digest: dict[str, list[str]] = {}
    for row in digests:
        if row.get("md5"):
            by_digest.setdefault(row["md5"], []).append(row["path"])
    duplicates = [
        {"md5": digest, "files": len(members), "examples": members[:3], "members": members}
        for digest, members in by_digest.items() if len(members) > 1
    ]
    with get_db.locked_connection() as conn:
        catalog_duplicates = persist_duplicates(conn, catalog_result["source_id"], duplicates)
    las_files = [row["path"] for row in files if row["ext"] in LAS_EXTS]
    phase(session_id, f"sweeping {len(las_files)} LAS headers")
    swept = sweep_las_headlines(root, las_files)["files"]
    with get_db.locked_connection() as conn:
        for row in swept:
            asset = conn.execute(
                "SELECT asset_id FROM inventory_assets WHERE source_id = ? AND relative_path = ? AND is_active = TRUE",
                [catalog_result["source_id"], row["path"]],
            ).fetchone()
            if not asset:
                continue
            probe = {"status": "probed", **{key: value for key, value in row.items() if key != "path"}}
            persist_probe(conn, asset[0], probe)
            if "error" not in row:
                persist_named_semantics(conn, asset[0], row.get("mnemonics", []), dataset_type="las",
                                       depth_from=row.get("start"), depth_to=row.get("stop"),
                                       depth_unit=row.get("unit"))
    wells = _aggregate(files, swept)
    return {
        "root": root,
        "total_files": scan["total_files"],
        "total_bytes": scan["total_bytes"],
        "histogram": scan["histogram"],
        "wells": wells,
        "duplicate_groups": len(duplicates),
        "duplicates": duplicates[:5],
        "las_swept": len([row for row in swept if "error" not in row]),
        "las_errors": len([row for row in swept if "error" in row]),
        "duplicate_assets": catalog_duplicates,
        "catalog": catalog_result,
    }


def _aggregate(files: list[dict], swept: list[dict]) -> list[dict]:
    by_well: dict[str, dict] = {}
    for row in swept:
        if "error" in row:
            continue
        well = row.get("well") or "Unknown"
        slot = by_well.setdefault(well, {"well": well, "n_las": 0, "n_dlis": 0,
                                         "families": set(), "depth_from": None, "depth_to": None})
        slot["n_las"] += 1
        for mnemonic in row.get("mnemonics") or []:
            if mnemonic and mnemonic.upper() not in ("DEPT", "DEPTH"):
                slot["families"].add(_family(mnemonic))
        start, stop = row.get("start"), row.get("stop")
        # Headers with garbage numerics parse to None; a defensive numeric
        # filter keeps one weird file from crashing the whole survey.
        start = start if isinstance(start, (int, float)) else None
        stop = stop if isinstance(stop, (int, float)) else None
        if start is not None and stop is not None:
            slot["depth_from"] = start if slot["depth_from"] is None else min(slot["depth_from"], start)
            slot["depth_to"] = stop if slot["depth_to"] is None else max(slot["depth_to"], stop)
    for row in files:
        if row["ext"] not in ("dlis", "lis"):
            continue
        well = _well_from_path(row["path"])
        slot = by_well.setdefault(well, {"well": well, "n_las": 0, "n_dlis": 0,
                                         "families": set(), "depth_from": None, "depth_to": None})
        slot["n_dlis"] += 1
    wells = []
    for slot in sorted(by_well.values(), key=lambda item: item["well"]):
        slot["families"] = sorted(family for family in slot["families"] if family != "OTHER")
        wells.append(slot)
    return wells


_family_cache: dict[str, str] = {}


def _family(mnemonic: str) -> str:
    key = (mnemonic or "").upper()
    if key not in _family_cache:
        with get_db.locked_connection():
            _family_cache[key] = resolve_family(get_db.get_connection(), mnemonic)
    return _family_cache[key]


def _well_from_path(rel: str) -> str:
    parts = Path(rel).parts
    return parts[0] if parts else "Unknown"


def _summary_path(session_id: str) -> Path | None:
    from database.connection_project import get_active_project

    project = get_active_project().get("project_path")
    if not project:
        return None
    folder = Path(project) / "metadata" / "archive_intake"
    folder.mkdir(parents=True, exist_ok=True)
    return folder / f"recon_{session_id}.json"


def _write_summary(session_id: str, payload: dict) -> None:
    path = _summary_path(session_id)
    if path is not None:
        path.write_text(json.dumps(payload, default=str), encoding="utf-8")


def _read_summary(session_id: str) -> dict | None:
    path = _summary_path(session_id)
    if path is None or not path.exists():
        return None
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    return data if isinstance(data, dict) else None
