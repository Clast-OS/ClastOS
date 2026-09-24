import pytest

from database.connection import get_db
from services.archive_intake import hash_files, scan_archive, sweep_las_headers
from services.archive_intake.scan import resolve_root
from services.sops import execute_sop_plan, preview_sop_plan, resolve_sop
from tests.agent_tool_runtime import invoke_tool
from tests.workflow_fixtures import workflow_client  # noqa: F401

LAS_TEXT = """~VERSION INFORMATION
 VERS. 2.0 : CWLS LOG ASCII STANDARD - VERSION 2.0
 WRAP. NO : ONE LINE PER DEPTH STEP
~WELL INFORMATION
 STRT.M 1000.0 : START DEPTH
 STOP.M 1001.0 : STOP DEPTH
 STEP.M 0.5 : STEP
 NULL. -999.25 : NULL VALUE
 COMP. ANY : COMPANY
 WELL. TEST-1 : WELL NAME
 FLD . FIELD : FIELD
 CTRY. CT : COUNTRY
 UWI . 123 : UWI
~CURVE INFORMATION
 DEPT.M : DEPTH
 GR .GAPI : GAMMA RAY
~A
1000.0 50.0
1000.5 55.0
1001.0 60.0
"""


def _archive(tmp_path, *, duplicate=False):
    root = tmp_path / "archive"
    (root / "well-a").mkdir(parents=True)
    (root / "well-a" / "a.las").write_text(LAS_TEXT)
    (root / "well-a" / "notes.txt").write_text("hello")
    if duplicate:
        (root / "well-b").mkdir()
        (root / "well-b" / "a_copy.las").write_text(LAS_TEXT)
    return root


def test_scan_pages_and_histograms(tmp_path):
    root = _archive(tmp_path)
    first = scan_archive(str(root), limit=1)
    assert first["total_files"] == 2
    assert first["histogram"]["las"]["count"] == 1
    assert first["next_cursor"] == 1
    second = scan_archive(str(root), cursor=1, limit=1)
    assert second["next_cursor"] is None
    las_only = scan_archive(str(root), extensions=["las"])
    assert las_only["total_files"] == 1


def test_scan_skips_vault_and_metadata_copies(tmp_path):
    root = tmp_path / "archive"
    (root / "vault").mkdir(parents=True)
    (root / "vault" / "copy.las").write_text(LAS_TEXT)
    (root / "metadata").mkdir()
    (root / "metadata" / "m.las").write_text(LAS_TEXT)
    (root / "real.las").write_text(LAS_TEXT)
    result = scan_archive(str(root))
    assert result["total_files"] == 1
    assert result["files"][0]["path"] == "real.las"


def test_scan_rejects_bad_roots(tmp_path, workflow_client):
    with pytest.raises(ValueError):
        scan_archive("relative/path")
    with pytest.raises(ValueError):
        scan_archive(str(tmp_path / "missing"))


def test_hash_groups_duplicates_and_caches(workflow_client, tmp_path):
    root = _archive(tmp_path, duplicate=True)
    result = hash_files(str(root), ["well-a/a.las", "well-b/a_copy.las"])
    digests = {row["md5"] for row in result["files"]}
    assert len(digests) == 1
    rerun = hash_files(str(root), ["well-a/a.las"])
    assert rerun["files"][0]["method"] == "cache"


def test_sweep_las_headers_and_dlis_refusal(tmp_path):
    root = _archive(tmp_path)
    (root / "well-a" / "run.dlis").write_bytes(b"\x00" * 64)
    result = sweep_las_headers(str(root), ["well-a/a.las", "well-a/run.dlis"])
    assert result["swept"] == 2
    las = result["files"][0]
    assert las["well"] == "TEST-1"
    assert las["curve_count"] == 2
    assert "GR" in las["mnemonics"]
    assert "inventoried, not parsed" in result["files"][1]["error"]


def test_sweep_headlines_matches_lasio(tmp_path):
    from services.archive_intake import sweep_las_headlines

    root = _archive(tmp_path)
    result = sweep_las_headlines(str(root), ["well-a/a.las"])
    row = result["files"][0]
    assert row["well"] == "TEST-1"
    assert row["start"] == 1000.0 and row["stop"] == 1001.0
    assert row["null"] == -999.25
    assert "GR" in row["mnemonics"]


def test_archive_agent_tools(workflow_client, tmp_path):
    root = _archive(tmp_path)
    scanned = invoke_tool("scan_archive", {"root": str(root), "limit": 50})
    assert scanned["total_files"] == 2
    swept = invoke_tool("sweep_las_headers", {"root": str(root), "rel_paths": ["well-a/a.las"]})
    assert swept["files"][0]["well"] == "TEST-1"


def test_recon_session_end_to_end(workflow_client, tmp_path):
    import time

    root = _archive(tmp_path, duplicate=True)
    started = invoke_tool("start_archive_recon", {"root": str(root)})
    session_id = started["session_id"]
    deadline = time.time() + 60
    status = invoke_tool("get_recon_status", {"session_id": session_id})
    while not status.get("summary") and time.time() < deadline:
        time.sleep(0.2)
        status = invoke_tool("get_recon_status", {"session_id": session_id})
    summary = status["summary"]
    assert summary["total_files"] == 3
    assert summary["duplicate_groups"] == 1
    assert summary["las_swept"] == 2
    wells = {row["well"]: row for row in summary["wells"]}
    assert wells["TEST-1"]["n_las"] == 2
    assert "GR" in wells["TEST-1"]["families"]


def test_wait_recon_returns_summary(workflow_client, tmp_path):
    from services.archive_intake import start_recon, wait_recon_status

    root = _archive(tmp_path)
    session_id = start_recon(str(root))["session_id"]
    status = wait_recon_status(session_id, timeout_seconds=60)
    assert status.get("summary", {}).get("total_files") == 2
    assert "timed_out" not in status


def test_recon_repeat_start_returns_active_session(tmp_path):
    from services.archive_intake import start_recon

    root = _archive(tmp_path)
    # A tiny survey can finish between the two start calls under thread
    # preemption; 150 files keep the run comfortably longer than the gap.
    for i in range(150):
        (root / f"filler_{i}.txt").write_text("x")
    first = start_recon(str(root))
    second = start_recon(str(root))
    assert second["status"] == "already_running"
    assert second["session_id"] == first["session_id"]


def test_big_intake_sop_ready(workflow_client):
    assert resolve_sop("/big intake")["id"] == "big-archive-intake"
    with get_db.locked_connection() as conn:
        preview = preview_sop_plan(conn, "/big-archive-intake", ["A-1"])
    assert preview["status"] == "ready"
    ids = [step["node_id"] for step in preview["steps"]]
    assert ids[0] == "skill:db-recon"
    assert ids[-1] == "skill:load-to-clastos"
    with get_db.locked_connection() as conn:
        result = execute_sop_plan(conn, "/big-archive-intake", True, ["A-1"])
    assert result["status"] == "done"
    assert all(row["result"]["status"] == "guidance" for row in result["results"])
