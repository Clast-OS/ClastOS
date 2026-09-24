"""Agent load_files_from_folder tool: one folder of LAS/DLIS files into the project."""
from pathlib import Path

from database.connection import get_db
from database.connection_project import get_active_project
from tests.agent_tool_runtime import invoke_tool
from tests.dlis_fixture_files import write_dlis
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
 WELL. FOLDER-WELL : WELL NAME
 FLD . FIELD : FIELD
 CTRY. CT : COUNTRY
 UWI . 456 : UWI
~CURVE INFORMATION
 DEPT.M : DEPTH
 GR .GAPI : GAMMA RAY
~A
1000.0 50.0
1000.5 55.0
1001.0 60.0
"""


def _write_las(path: Path, well: str) -> Path:
    path.write_text(LAS_TEXT.replace("FOLDER-WELL", well), encoding="utf-8")
    return path


def test_load_folder_commits_las_and_dlis(workflow_client, tmp_path):
    folder = tmp_path / "logs"
    folder.mkdir()
    _write_las(folder / "well_a.las", "FOLDER-WELL")
    write_dlis(folder / "well_b.dlis", well="DLIS-WELL")

    result = invoke_tool("load_files_from_folder", {"folder_path": str(folder)})

    assert result["status"] == "complete"
    assert [r["status"] for r in result["results"]] == ["committed", "committed"]
    wells = invoke_tool("list_wells", {})["wells"]
    names = [well["well_name"] for well in wells]
    assert "FOLDER-WELL" in names
    assert "DLIS-WELL" in names
    conn = get_db.get_connection()
    gr_rows = conn.execute(
        "SELECT COUNT(*) FROM curve_data cd JOIN curves c ON cd.curve_id = c.curve_id"
        " WHERE c.curve_name = 'GR' AND c.well_id = (SELECT well_id FROM wells WHERE well_name = 'FOLDER-WELL')"
    ).fetchone()[0]
    assert gr_rows == 3
    # Vault holds byte-for-byte copies of both originals (D-002).
    vault_files = conn.execute(
        "SELECT file_name, file_path FROM vault_files WHERE file_name IN ('well_a.las', 'well_b.dlis')"
    ).fetchall()
    assert {row[0] for row in vault_files} == {"well_a.las", "well_b.dlis"}
    for _name, rel in vault_files:
        assert (Path(get_active_project()["project_path"]) / rel).exists()


def test_load_folder_dry_run_includes_header_preview(workflow_client, tmp_path):
    folder = tmp_path / "logs"
    folder.mkdir()
    _write_las(folder / "preview.las", "PREVIEW-WELL")

    result = invoke_tool("load_files_from_folder", {"folder_path": str(folder), "dry_run": True})

    entry = result["results"][0]
    assert entry["status"] == "vaulted_not_committed"
    assert entry["well"] == "PREVIEW-WELL"
    assert entry["curves"] == 2  # DEPT + GR, headers only, no follow-up analyze needed
    assert entry["start"] == 1000.0
    assert entry["stop"] == 1001.0
    assert result["follow_up"].startswith("none")


def test_load_folder_dry_run_reuses_vaulted_bytes(workflow_client, tmp_path):
    folder = tmp_path / "logs"
    folder.mkdir()
    _write_las(folder / "repeat.las", "REPEAT-WELL")
    conn = get_db.get_connection()

    first = invoke_tool("load_files_from_folder", {"folder_path": str(folder), "dry_run": True})
    count = conn.execute("SELECT COUNT(*) FROM vault_files WHERE file_name = 'repeat.las'").fetchone()[0]
    second = invoke_tool("load_files_from_folder", {"folder_path": str(folder), "dry_run": True})

    assert second["results"][0].get("vaulted") == "reused"
    assert second["results"][0]["vault_file_path"] == first["results"][0]["vault_file_path"]
    again = conn.execute("SELECT COUNT(*) FROM vault_files WHERE file_name = 'repeat.las'").fetchone()[0]
    assert again == count


def _snapshot_with_data_directory(folder: str) -> None:
    from agent.context_models import UIStateSnapshot
    from database.connection_project import get_active_project
    from services.agent_context import agent_context_service

    agent_context_service.put(UIStateSnapshot(
        snapshot_id="data-dir-test",
        created_at="2026-01-01T00:00:00",
        source="passive",
        project_context={
            "project_id": get_active_project().get("project_id"),
            "data_directory": folder,
        },
    ))


def test_load_folder_defaults_to_snapshot_data_directory(workflow_client, tmp_path):
    from services.agent_context import agent_context_service

    folder = tmp_path / "logs"
    folder.mkdir()
    _write_las(folder / "auto.las", "AUTO-WELL")
    _snapshot_with_data_directory(str(folder))
    try:
        result = invoke_tool("load_files_from_folder", {})
    finally:
        agent_context_service.reset()

    assert result["folder_path"] == str(folder)
    assert result["results"][0]["well"] == "AUTO-WELL"
    assert result["status"] == "complete"
    assert result["results"][0]["status"] == "committed"
    wells = invoke_tool("list_wells", {})["wells"]
    assert "AUTO-WELL" in [well["well_name"] for well in wells]


def test_load_folder_without_path_or_directory_asks(workflow_client, tmp_path):
    from services.agent_context import agent_context_service

    agent_context_service.reset()
    try:
        invoke_tool("load_files_from_folder", {"dry_run": True})
        raised = False
    except Exception as exc:
        raised = "data directory" in str(exc).lower()
    assert raised


def test_load_folder_refuses_project_folder(workflow_client, tmp_path):
    from database.connection_project import get_active_project

    project_path = get_active_project()["project_path"]
    try:
        invoke_tool("load_files_from_folder", {"folder_path": project_path, "dry_run": True})
        raised = False
    except Exception as exc:
        raised = "project folder" in str(exc).lower()
    assert raised


def test_load_folder_dry_run_vaults_without_committing(workflow_client, tmp_path):
    folder = tmp_path / "logs"
    folder.mkdir()
    _write_las(folder / "preview.las", "PREVIEW-WELL")

    result = invoke_tool("load_files_from_folder", {"folder_path": str(folder), "dry_run": True})

    assert result["status"] == "partial"
    assert result["results"][0]["status"] == "vaulted_not_committed"
    wells = invoke_tool("list_wells", {})["wells"]
    assert "PREVIEW-WELL" not in [well["well_name"] for well in wells]
    conn = get_db.get_connection()
    # Vault-first holds in dry run: the original bytes are archived (D-023).
    stored = conn.execute("SELECT file_path FROM vault_files WHERE file_name = 'preview.las'").fetchall()
    assert len(stored) == 1


def test_load_folder_isolates_failed_file(workflow_client, tmp_path):
    folder = tmp_path / "logs"
    folder.mkdir()
    _write_las(folder / "good.las", "GOOD-WELL")
    # A text file that is neither valid LAS nor CSV: lasio fails, commit reports 400.
    (folder / "broken.las").write_text("totally not a log file\njust plain text\n", encoding="utf-8")
    (folder / "notes.txt").write_text("not a log", encoding="utf-8")

    result = invoke_tool("load_files_from_folder", {"folder_path": str(folder)})

    assert result["status"] == "partial"
    by_name = {r["file_name"]: r for r in result["results"]}
    assert by_name["good.las"]["status"] == "committed"
    assert by_name["broken.las"]["status"] == "failed"
    assert by_name["broken.las"]["reason"]
    assert "notes.txt" not in by_name  # non-log extensions are never touched
    wells = invoke_tool("list_wells", {})["wells"]
    assert "GOOD-WELL" in [well["well_name"] for well in wells]


def test_load_folder_missing_dir_raises_retry(workflow_client, tmp_path):
    missing = tmp_path / "nope"
    try:
        invoke_tool("load_files_from_folder", {"folder_path": str(missing)})
        raised = False
    except Exception as exc:
        raised = "Folder not found" in str(exc)
    assert raised


def test_load_folder_without_project_raises_retry(workflow_client, monkeypatch, tmp_path):
    from database.connection_project import set_active_project

    folder = tmp_path / "logs"
    folder.mkdir()
    _write_las(folder / "well_a.las", "FOLDER-WELL")
    set_active_project("", "", "")
    try:
        invoke_tool("load_files_from_folder", {"folder_path": str(folder)})
        raised = False
    except Exception as exc:
        raised = "No active project" in str(exc)
    assert raised
    set_active_project("p1", str(tmp_path), "Workflow")


def test_load_folder_reuses_existing_well(workflow_client, tmp_path):
    folder = tmp_path / "logs"
    folder.mkdir()
    _write_las(folder / "well_a.las", "FOLDER-WELL")

    first = invoke_tool("load_files_from_folder", {"folder_path": str(folder)})
    assert first["status"] == "complete"
    first_stats = first["results"][0]["stats"]
    assert first_stats["wells_created"] == 1

    second = invoke_tool("load_files_from_folder", {"folder_path": str(folder)})
    assert second["status"] == "complete"
    second_stats = second["results"][0]["stats"]
    assert second_stats["wells_created"] == 0
    assert second["results"][0]["well_id"] == first["results"][0]["well_id"]
