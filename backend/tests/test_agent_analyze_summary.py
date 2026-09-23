"""analyze_las is header-only: identity and curve list, no data arrays."""

from database.connection import get_db
from database.connection_project import get_active_project
from services.las_parser_service_parse import parse_las_headers
from tests.agent_tool_runtime import invoke_tool
from tests.workflow_fixtures import workflow_client  # noqa: F401
from vault.vault_store import store_file

LAS_TEXT = """~VERSION INFORMATION
 VERS. 2.0 : CWLS LOG ASCII STANDARD - VERSION 2.0
 WRAP. NO : ONE LINE PER DEPTH STEP
~WELL INFORMATION
 STRT.M 1000.0 : START DEPTH
 STOP.M 1002.0 : STOP DEPTH
 STEP.M 0.5 : STEP
 NULL. -999.25 : NULL VALUE
 WELL. SUMMARY-WELL : WELL NAME
~CURVE INFORMATION
 DEPT.M : DEPTH
 GR .GAPI : GAMMA RAY
 DT .US/F : SONIC
~A
 1000.0 50.0 100.0
 1000.5 55.0 -999.25
 1001.0 60.0 110.0
 1001.5 -999.25 115.0
 1002.0 70.0 120.0
"""

EMBEDDED_UNIT_TEXT = """~VERSION INFORMATION
 VERS. 2.0 : CWLS LOG ASCII STANDARD - VERSION 2.0
 WRAP. NO : ONE LINE PER DEPTH STEP
~WELL INFORMATION
 STRT.0.1 in          78840.00000 : START DEPTH
 STOP.0.1 in        1388160.00000 : STOP DEPTH
 STEP.0.1 in             60.00000 : STEP
 NULL.                    -999.25 : NULL VALUE
 WELL.                   15/9-F-4 : WELL
~CURVE INFORMATION
 DEPT.0.1 in : DEPTH
 GR  .API    : GAMMA RAY
~A
 78840.0 10.0
 78900.0 11.0
"""


def test_parse_las_headers_reads_identity_without_data(tmp_path):
    path = tmp_path / "head.las"
    path.write_text(LAS_TEXT, encoding="utf-8")

    result = parse_las_headers(str(path))

    assert result["header_only"] is True
    assert result["well_metadata"]["WELL"] == "SUMMARY-WELL"
    assert result["well_metadata"]["STRT"] == 1000.0
    assert result["well_metadata"]["STOP"] == 1002.0
    assert [c["mnemonic_original"] for c in result["curves"]] == ["DEPT", "GR", "DT"]
    assert all("data" not in curve for curve in result["curves"])
    assert "primary_depths" not in result


def test_parse_las_headers_coerces_embedded_unit_depths(tmp_path):
    path = tmp_path / "embedded.las"
    path.write_text(EMBEDDED_UNIT_TEXT, encoding="utf-8")

    result = parse_las_headers(str(path))

    assert result["well_metadata"]["WELL"] == "15/9-F-4"
    assert result["well_metadata"]["STRT"] == 78840.0
    assert result["well_metadata"]["STOP"] == 1388160.0
    assert result["well_metadata"]["STEP"] == 60.0


def test_analyze_las_returns_header_summary_without_arrays(workflow_client, tmp_path):
    src = tmp_path / "summary.las"
    src.write_text(LAS_TEXT, encoding="utf-8")
    user_id = get_db.get_connection().execute("SELECT user_id FROM users LIMIT 1").fetchone()[0]
    stored = store_file(get_active_project()["project_path"], str(src), user_id)

    result = invoke_tool("analyze_las", {"vault_file_path": stored["file_path"]})

    assert result["vault_file_path"] == stored["file_path"]
    assert "duplicate_well" in result
    parsed = result["parser_result"]
    assert parsed["header_only"] is True
    assert parsed["well_metadata"]["WELL"] == "SUMMARY-WELL"
    assert parsed["curve_count"] == 3
    assert [c["mnemonic_original"] for c in parsed["curves"]] == ["DEPT", "GR", "DT"]
    assert parsed["depth_from"] == 1000.0
    assert parsed["depth_to"] == 1002.0
    # No data arrays anywhere: these are what overflowed a 35k window.
    dumped = repr(result)
    assert "quality_flags" not in dumped
    assert "primary_depths" not in dumped
    for curve in parsed["curves"]:
        assert "values" not in curve
        assert "min" not in curve
