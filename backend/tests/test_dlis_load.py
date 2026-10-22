"""DLIS load tests: /load/analyze, /load/commit, and the agent analyze_dlis tool."""
import json
import os
import uuid

import numpy as np
import pytest
from fastapi.testclient import TestClient

from database.connection import get_db
from tests.dlis_fixture_files import (
    write_dlis,
    write_indexless_frame_dlis,
    write_two_frame_dlis,
    write_two_logical_file_dlis,
    write_waveform_dlis,
)

pytest.importorskip("dliswriter")

client = TestClient(__import__("main").app)


@pytest.fixture
def test_project(tmp_path):
    project_path = str(tmp_path / "test_project")
    os.makedirs(project_path)
    db_path = os.path.join(project_path, "project.duckdb")
    import duckdb
    from database.schema import init_schema
    conn = duckdb.connect(db_path)
    init_schema(conn, lightweight=True)
    get_db.initialize(db_path)
    user_id = str(uuid.uuid4())
    conn.execute(
        "INSERT INTO users (user_id, username, machine_name, role)"
        " VALUES (?, 'tester', 'test-machine', 'admin')",
        [user_id],
    )
    conn.execute(
        "INSERT INTO projects (project_id, project_name, coordinate_system,"
        " depth_reference, unit_system, created_by, software_version)"
        " VALUES (?, 'Test Project', 'EPSG:4326', 'KB', 'm', ?, '0.1.0')",
        [str(uuid.uuid4()), user_id],
    )
    return project_path


def _stage_dlis(test_project, file_name="test.dlis", writer=write_dlis, **kwargs):
    vault_dir = os.path.join(test_project, "vault")
    os.makedirs(vault_dir, exist_ok=True)
    writer(os.path.join(vault_dir, file_name), **kwargs)
    conn = get_db.get_connection()
    user_id = conn.execute("SELECT user_id FROM users LIMIT 1").fetchone()[0]
    conn.execute(
        "INSERT INTO vault_files (file_id, file_name, file_path, file_type,"
        " file_size_bytes, checksum_sha256, loaded_by)"
        " VALUES (?, ?, ?, 'dlis', 100, 'mock-hash', ?)",
        [file_name, file_name, f"vault/{file_name}", user_id],
    )
    return conn


def test_analyze_lists_logical_files_and_channels(test_project):
    _stage_dlis(test_project)
    response = client.post(
        "/load/analyze",
        json={"vault_file_path": "test.dlis", "project_path": test_project},
    )
    assert response.status_code == 200
    parser_result = response.json()["parser_result"]
    assert parser_result["file_type"] == "dlis"
    assert parser_result["well_metadata"]["WELL"] == "TEST-WELL"
    assert {curve["mnemonic_original"] for curve in parser_result["curves"]} == {"DEPT", "GR"}
    assert parser_result["logical_files"][0]["frames"][0]["channels"] == ["DEPT", "GR"]


def test_analyze_second_logical_file(test_project):
    _stage_dlis(test_project, file_name="two.dlis", writer=write_two_logical_file_dlis)
    response = client.post(
        "/load/analyze",
        json={"vault_file_path": "two.dlis", "project_path": test_project,
              "logical_file_index": 1},
    )
    assert response.status_code == 200
    parser_result = response.json()["parser_result"]
    assert parser_result["well_metadata"]["WELL"] == "WELL-B"
    assert parser_result["selected_frame"] == "FRAME-1"


def test_analyze_unknown_frame_is_plain_english(test_project):
    _stage_dlis(test_project)
    response = client.post(
        "/load/analyze",
        json={"vault_file_path": "test.dlis", "project_path": test_project,
              "frame_name": "NOPE"},
    )
    assert response.status_code == 400
    assert "NOPE" in response.json()["detail"]


def test_commit_writes_well_dataset_curves_and_data(test_project):
    conn = _stage_dlis(test_project)
    response = client.post(
        "/load/commit",
        json={"project_path": test_project, "vault_file_path": "test.dlis",
              "filename": "test.dlis"},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "complete"
    assert body["stats"]["curves_written"] == 2
    assert body["stats"]["datasets_created"] == 1
    assert body["stats"]["frames_loaded"] == 1
    assert body["datasets"][0]["frame"] == "TEST-FRAME"

    well = conn.execute("SELECT well_id, well_name FROM wells WHERE well_name = 'TEST-WELL'").fetchone()
    assert well is not None
    dataset = conn.execute(
        "SELECT dataset_id, dataset_type, dataset_name FROM datasets WHERE well_id = ?",
        [well[0]],
    ).fetchone()
    assert dataset[1] == "DLIS"
    assert dataset[2] == "TEST-FRAME"
    rows = conn.execute(
        "SELECT COUNT(*) FROM curve_data WHERE curve_id IN"
        " (SELECT curve_id FROM curves WHERE dataset_id = ?)",
        [dataset[0]],
    ).fetchone()[0]
    assert rows == 20
    depths = conn.execute(
        "SELECT DISTINCT depth FROM curve_data WHERE curve_id IN"
        " (SELECT curve_id FROM curves WHERE dataset_id = ?)"
        " ORDER BY depth",
        [dataset[0]],
    ).fetchall()
    assert [row[0] for row in depths] == pytest.approx(np.arange(100.0, 105.0, 0.5).tolist())


def test_commit_stores_waveform_channels_compactly(test_project):
    from services import waveform_store

    conn = _stage_dlis(test_project, file_name="wave.dlis", writer=write_waveform_dlis)
    response = client.post(
        "/load/commit",
        json={"project_path": test_project, "vault_file_path": "wave.dlis",
              "filename": "wave.dlis"},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["stats"]["waveform_channels_written"] == 2
    dataset = body["datasets"][0]
    assert dataset["waveform_channels"] == ["WFA3_MONO", "FARR"]
    assert dataset["skipped_waveform_channels"] == []
    dataset_id = dataset["dataset_id"]

    # The dataset keeps advertising its stored waveform channels.
    advertised = json.loads(conn.execute(
        "SELECT waveform_channels FROM datasets WHERE dataset_id = ?",
        [dataset_id],
    ).fetchone()[0])
    assert advertised == ["WFA3_MONO", "FARR"]

    channels = waveform_store.list_waveform_channels(conn, dataset_id)
    assert [c["channel_name"] for c in channels] == ["FARR", "WFA3_MONO"]
    assert channels[1]["shape"] == [8, 32]
    assert channels[1]["depth_from"] == pytest.approx(100.0)
    assert channels[1]["depth_to"] == pytest.approx(103.5)

    wave = waveform_store.load_waveform_channel(conn, dataset_id, "WFA3_MONO")
    assert wave["value_dtype"] == "int16"
    assert wave["values"].dtype == np.int16
    assert wave["values"].shape == (8, 32)
    # The fixture's depths descend; storage must follow the depth sort.
    expected = np.arange(7 * 32, 8 * 32, dtype=np.int16) - 1000
    assert (wave["values"][0] == expected).all()
    assert wave["depths"] == pytest.approx(np.arange(100.0, 104.0, 0.5).tolist())
    assert wave["depths_original"] == pytest.approx(np.arange(100.0, 104.0, 0.5).tolist())

    # Compact by construction: one int16 per sample, nothing padded.
    stored_bytes = conn.execute(
        "SELECT octet_length(values) FROM waveform_channels"
        " WHERE dataset_id = ? AND channel_name = 'WFA3_MONO'",
        [dataset_id],
    ).fetchone()[0]
    assert stored_bytes == 8 * 32 * 2

    farr = waveform_store.load_waveform_channel(conn, dataset_id, "FARR")
    assert farr["value_dtype"] == "float32"
    assert farr["values"].shape == (8, 4)
    assert farr["values"][0] == pytest.approx(np.linspace(-1.0, 1.0, 32).reshape(8, 4)[-1])

    # The project tree must actually show what was stored: the inventory view
    # reads the waveform_channels rows, not the dataset's name summary.
    wells = client.get("/projects/wells").json()["wells"]
    tree_dataset = next(
        ds for w in wells for ds in w["datasets"] if ds["id"] == dataset_id
    )
    by_name = {
        wf["channel_name"]: wf for wf in tree_dataset["waveform_channels"]
    }
    assert by_name["WFA3_MONO"]["shape"] == [8, 32]
    assert by_name["WFA3_MONO"]["value_dtype"] == "int16"
    assert by_name["WFA3_MONO"]["n_levels"] == 8
    assert by_name["FARR"]["value_dtype"] == "float32"


def test_commit_reuses_existing_well(test_project):
    conn = _stage_dlis(test_project)
    first = client.post(
        "/load/commit",
        json={"project_path": test_project, "vault_file_path": "test.dlis",
              "filename": "test.dlis"},
    )
    second = client.post(
        "/load/commit",
        json={"project_path": test_project, "vault_file_path": "test.dlis",
              "filename": "test.dlis"},
    )
    assert first.status_code == 200 and second.status_code == 200
    assert first.json()["stats"]["wells_created"] == 1
    assert second.json()["stats"]["wells_created"] == 0
    assert conn.execute("SELECT COUNT(*) FROM wells").fetchone()[0] == 1
    assert conn.execute("SELECT COUNT(*) FROM datasets").fetchone()[0] == 2


def test_commit_loads_every_frame_with_original_names(test_project):
    conn = _stage_dlis(
        test_project, file_name="frames.dlis", writer=write_two_frame_dlis
    )
    response = client.post(
        "/load/commit",
        json={"project_path": test_project, "vault_file_path": "frames.dlis",
              "filename": "frames.dlis"},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["stats"]["frames_loaded"] == 2
    assert body["stats"]["frames_skipped"] == 0
    assert [item["frame"] for item in body["datasets"]] == ["FRAME-A", "FRAME-B"]

    names = conn.execute(
        "SELECT dataset_name FROM datasets ORDER BY dataset_name"
    ).fetchall()
    assert [row[0] for row in names] == ["FRAME-A", "FRAME-B"]
    by_dataset = conn.execute(
        "SELECT d.dataset_name, c.curve_name FROM datasets d"
        " JOIN curves c ON c.dataset_id = d.dataset_id"
        " ORDER BY d.dataset_name, c.curve_name"
    ).fetchall()
    assert by_dataset == [
        ("FRAME-A", "DEPT"), ("FRAME-A", "GR"),
        ("FRAME-B", "DEPT2"), ("FRAME-B", "DT"),
    ]
    assert conn.execute("SELECT COUNT(*) FROM wells").fetchone()[0] == 1


def test_commit_loads_frames_from_every_logical_file(test_project):
    conn = _stage_dlis(
        test_project, file_name="two.dlis", writer=write_two_logical_file_dlis
    )
    response = client.post(
        "/load/commit",
        json={"project_path": test_project, "vault_file_path": "two.dlis",
              "filename": "two.dlis"},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["stats"]["datasets_created"] == 2
    assert body["stats"]["wells_created"] == 2
    assert {item["well_name"] for item in body["datasets"]} == {"WELL-A", "WELL-B"}

    rows = conn.execute(
        "SELECT w.well_name, d.dataset_name FROM datasets d"
        " JOIN wells w ON w.well_id = d.well_id"
        " ORDER BY w.well_name"
    ).fetchall()
    assert rows == [("WELL-A", "FRAME-0"), ("WELL-B", "FRAME-1")]


def test_commit_explicit_frame_loads_only_that_frame(test_project):
    conn = _stage_dlis(
        test_project, file_name="frames.dlis", writer=write_two_frame_dlis
    )
    response = client.post(
        "/load/commit",
        json={"project_path": test_project, "vault_file_path": "frames.dlis",
              "filename": "frames.dlis", "frame_name": "FRAME-B"},
    )
    assert response.status_code == 200
    assert response.json()["stats"]["datasets_created"] == 1
    names = conn.execute("SELECT dataset_name FROM datasets").fetchall()
    assert [row[0] for row in names] == ["FRAME-B"]
    curves = conn.execute("SELECT curve_name FROM curves ORDER BY curve_name").fetchall()
    assert [row[0] for row in curves] == ["DEPT2", "DT"]


def test_commit_skips_unloadable_frame_with_plain_reason(test_project):
    conn = _stage_dlis(
        test_project, file_name="mixed.dlis", writer=write_indexless_frame_dlis
    )
    response = client.post(
        "/load/commit",
        json={"project_path": test_project, "vault_file_path": "mixed.dlis",
              "filename": "mixed.dlis"},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["stats"]["frames_loaded"] == 1
    assert body["stats"]["frames_skipped"] == 1
    assert body["skipped_frames"][0]["frame"] == "FRAME-B"
    assert "no depth index" in body["skipped_frames"][0]["reason"]
    names = conn.execute("SELECT dataset_name FROM datasets").fetchall()
    assert [row[0] for row in names] == ["FRAME-A"]


def test_commit_fails_plainly_when_no_frame_is_loadable(test_project):
    _stage_dlis(
        test_project, file_name="noindex.dlis",
        writer=write_dlis, with_index=False,
    )
    response = client.post(
        "/load/commit",
        json={"project_path": test_project, "vault_file_path": "noindex.dlis",
              "filename": "noindex.dlis"},
    )
    assert response.status_code == 400
    detail = response.json()["detail"]
    assert "No frames from 'noindex.dlis' could be loaded" in detail
    assert "no depth index" in detail


def test_agent_analyze_dlis_tool(workflow_client):
    from database.connection_project import get_active_project
    from tests.agent_tool_runtime import invoke_tool, tool_kind

    assert tool_kind("analyze_dlis") == "read"
    project_path = get_active_project()["project_path"]
    conn = get_db.get_connection()
    vault_dir = os.path.join(project_path, "vault")
    os.makedirs(vault_dir, exist_ok=True)
    write_dlis(os.path.join(vault_dir, "agent.dlis"), well="AGENT-WELL")
    user_id = conn.execute("SELECT user_id FROM users LIMIT 1").fetchone()[0]
    conn.execute(
        "INSERT INTO vault_files (file_id, file_name, file_path, file_type,"
        " file_size_bytes, checksum_sha256, loaded_by)"
        " VALUES (?, ?, ?, 'dlis', 100, 'mock-hash', ?)",
        ["agent.dlis", "agent.dlis", "vault/agent.dlis", user_id],
    )
    result = invoke_tool("analyze_dlis", {"vault_file_path": "agent.dlis"})
    assert result["parser_result"]["well_metadata"]["WELL"] == "AGENT-WELL"
    assert "job_id" in result


def test_agent_analyze_dlis_is_header_only(workflow_client, tmp_path):
    from tests.agent_tool_runtime import invoke_tool

    path = write_two_logical_file_dlis(tmp_path / "two.dlis")
    user_id = get_db.get_connection().execute("SELECT user_id FROM users LIMIT 1").fetchone()[0]
    from database.connection_project import get_active_project
    from vault.vault_store import store_file
    stored = store_file(get_active_project()["project_path"], path, user_id)

    result = invoke_tool("analyze_dlis", {"vault_file_path": stored["file_path"]})

    parsed = result["parser_result"]
    assert parsed["header_only"] is True
    assert len(parsed["logical_files"]) == 2
    assert parsed["suggested_frame"] == "FRAME-0"
    assert parsed["well_metadata"]["WELL"] == "WELL-A"
    assert parsed["well_metadata"]["STRT"] == 100.0
    frames = parsed["logical_files"][1]["frames"]
    assert [ch["name"] for ch in frames[0]["channels"]] == ["DEPT", "GR"]
    dumped = repr(result)
    assert "quality_flags" not in dumped
    assert "primary_depths" not in dumped


def test_agent_analyze_dlis_redirects_las(workflow_client):
    from tests.agent_tool_runtime import invoke_tool

    conn = get_db.get_connection()
    user_id = conn.execute("SELECT user_id FROM users LIMIT 1").fetchone()[0]
    conn.execute(
        "INSERT INTO vault_files (file_id, file_name, file_path, file_type,"
        " file_size_bytes, checksum_sha256, loaded_by)"
        " VALUES (?, ?, ?, 'las', 100, 'mock-hash', ?)",
        ["fake.las", "fake.las", "vault/fake.las", user_id],
    )
    result = invoke_tool("analyze_dlis", {"vault_file_path": "fake.las"})
    assert result["status"] == "use_analyze_las"
