from database.connection import get_db
from database.connection_project import get_active_project
from tests.agent_tool_runtime import invoke_tool
from tests.workflow_fixtures import workflow_client  # noqa: F401
from vault.vault_store import store_file

LAS_TEXT = """~VERSION INFORMATION
 VERS. 2.0 : CWLS LOG ASCII STANDARD - VERSION 2.0
 WRAP. NO : ONE LINE PER DEPTH STEP
~WELL INFORMATION
 STRT.M 1000.0 : START DEPTH
 STOP.M 1001.0 : STOP DEPTH
 STEP.M 0.5 : STEP
 NULL. -999.25 : NULL VALUE
 COMP. ANY : COMPANY
 WELL. COMMIT-WELL : WELL NAME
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


def _store(tmp_path, name: str, content: bytes) -> dict:
    src = tmp_path / name
    src.write_bytes(content)
    user_id = get_db.get_connection().execute("SELECT user_id FROM users LIMIT 1").fetchone()[0]
    project_path = get_active_project()["project_path"]
    return store_file(project_path, str(src), user_id)


def test_commit_log_loads_dlis_frame(workflow_client, tmp_path):
    from tests.dlis_fixture_files import write_dlis

    src = write_dlis(tmp_path / "run.dlis")
    user_id = get_db.get_connection().execute("SELECT user_id FROM users LIMIT 1").fetchone()[0]
    stored = store_file(get_active_project()["project_path"], src, user_id)
    preview = invoke_tool("analyze_dlis", {"vault_file_path": stored["file_path"]})
    assert preview["parser_result"]["suggested_frame"] == "TEST-FRAME"
    result = invoke_tool("commit_log", {"vault_file_path": stored["file_path"], "file_name": "run.dlis"})
    assert result["status"] == "complete"
    assert result["stats"]["curves_written"] >= 2
    wells = invoke_tool("list_wells", {})["wells"]
    assert "TEST-WELL" in [well["well_name"] for well in wells]


def test_commit_log_loads_las_file(workflow_client, tmp_path):
    stored = _store(tmp_path, "run.las", LAS_TEXT.encode())
    result = invoke_tool("commit_log", {"vault_file_path": stored["file_path"], "file_name": "run.las"})
    assert result["status"] == "complete"
    assert result["stats"]["curves_written"] >= 1
