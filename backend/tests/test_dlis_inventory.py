"""DLIS holdings inventory: scoping step before parse-load."""
import uuid
from datetime import datetime, timezone

import pytest

from database.connection import get_db
from services.dlis_inventory import derive_well_hint, list_dlis_holdings
from services.las_parser_service_parse import DLIS_REFUSAL, parse_las_file
from tests.agent_tool_runtime import invoke_tool, tool_kind
from tests.workflow_fixtures import workflow_client  # noqa: F401


def _vault_row(file_name, file_type="dlis", well_id=None):
    conn = get_db.get_connection()
    user_id = conn.execute("SELECT user_id FROM users LIMIT 1").fetchone()[0]
    file_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc)
    conn.execute(
        "INSERT INTO vault_files (file_id, well_id, file_name, file_path,"
        " file_type, file_size_bytes, checksum_sha256, date_loaded,"
        " loaded_by, source_system, is_verified, last_verified)"
        " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [file_id, well_id, file_name, f"vault/{file_id}.bin", file_type,
         128, "abc123", now, user_id, "test", True, now],
    )
    return file_id


def _well_id(name):
    row = get_db.get_connection().execute(
        "SELECT well_id FROM wells WHERE well_name = ?", [name]).fetchone()
    return row[0] if row else None


def test_holdings_grouped_per_well_from_filenames(workflow_client):
    _vault_row("A-1_RUN1.dlis")
    _vault_row("C-1_WIRELINE.dlis")
    result = list_dlis_holdings(get_db.get_connection())
    names = {row["file_name"] for row in result["holdings"]}
    assert {"A-1_RUN1.dlis", "C-1_WIRELINE.dlis"} <= names
    assert all(row["status"] == "inventoried" for row in result["holdings"])
    assert all(row["parse_attempted"] is False for row in result["holdings"])
    assert result["policy"]["parses_dlis_bytes"] is False
    assert result["policy"]["agent_parse_tool"] == "analyze_dlis"
    assert result["policy"]["loader"] == "analyze_dlis"


def test_linked_well_resolves_name_and_source(workflow_client):
    _vault_row("run_giant.dlis", well_id=_well_id("A-1"))
    result = list_dlis_holdings(get_db.get_connection())
    holding = next(row for row in result["holdings"] if row["file_name"] == "run_giant.dlis")
    assert holding["well"] == "A-1"
    assert holding["well_hint_source"] == "linked"


def test_user_hints_override_filenames(workflow_client):
    _vault_row("mystery_run.dlis")
    result = list_dlis_holdings(
        get_db.get_connection(), well_hints={"mystery_run.dlis": "B-1"})
    holding = next(row for row in result["holdings"] if row["file_name"] == "mystery_run.dlis")
    assert holding["well"] == "B-1"
    assert holding["well_hint_source"] == "user"


def test_las_sibling_loads_las_side_while_dlis_only_loads_dlis(workflow_client):
    _vault_row("A-1_IMAGE.dlis")
    _vault_row("A-1.las", file_type="las", well_id=_well_id("A-1"))
    _vault_row("C-9_SONIC.dlis")
    result = list_dlis_holdings(
        get_db.get_connection(),
        family_hints={"C-9_SONIC.dlis": ["SONIC"]},
        well_hints={"A-1_IMAGE.dlis": "A-1"},
    )
    by_well = {row["well"]: row for row in result["wells"]}
    assert by_well["A-1"]["disposition"] == "load_las_side"
    assert by_well["A-1"]["has_las_sibling"] is True
    assert by_well["C-9_SONIC"]["disposition"] == "load_dlis"
    assert by_well["C-9_SONIC"]["has_las_sibling"] is False
    assert "analyze_dlis" in by_well["C-9_SONIC"]["reason"]
    assert result["exceptions"] == []
    coverage = [row for row in result["coverage"] if row["well"] == "C-9_SONIC"]
    assert coverage and coverage[0]["family"] == "SONIC"
    assert coverage[0]["source"] == "dlis_holdings"
    assert coverage[0]["confidence"] == "declared_not_measured"


def test_derive_well_hint_never_touches_bytes(tmp_path):
    assert derive_well_hint("A-1_RUN1.dlis") == "A-1_RUN1"
    assert derive_well_hint("  C-9.lis  ") == "C-9"


def test_agent_tool_lists_holdings(workflow_client):
    _vault_row("B-1_GR.dlis")
    assert tool_kind("inventory_dlis_holdings") == "read"
    result = invoke_tool("inventory_dlis_holdings", {})
    assert "B-1_GR.dlis" in [row["file_name"] for row in result["holdings"]]


def test_analyze_las_refuses_dlis(workflow_client):
    file_id = _vault_row("C-9_IMAGE.dlis")
    result = invoke_tool("analyze_las", {"vault_file_path": file_id})
    assert result["status"] == "dlis_inventoried_not_parsed"
    assert "analyze_dlis" in result["guidance"]


def test_parse_las_file_refuses_dlis_paths(tmp_path):
    path = tmp_path / "run.dlis"
    path.write_bytes(b"\x20\x00\x00\x10payload")
    with pytest.raises(RuntimeError, match="analyze_dlis"):
        parse_las_file(str(path))
    assert "parse_dlis_file" in DLIS_REFUSAL
