"""Sonic Lab route tests.

The routes are thin, so the interesting assertions are: the source resolution
works, the payloads decode to the documented shapes, and a run can be queued,
polled, and read back without the request thread blocking.
"""
from __future__ import annotations

import base64
import json
import os
import time
import uuid

import numpy as np
import pytest

from database.connection import get_db
from database.connection_project import get_active_project
from services.acoustic_store import read_manifest, _stat_fingerprint, _write_manifest
from tests.acoustic_fixtures import build_cache, synthetic_fixture
from tests.workflow_fixtures import workflow_client  # noqa: F401


@pytest.fixture
def sonic_project(workflow_client):
    """The workflow project plus one vault DLIS whose cache is pre-built."""
    project = get_active_project()
    project_path = project["project_path"]
    conn = get_db.get_connection()
    well_id = conn.execute("SELECT well_id FROM wells ORDER BY well_name LIMIT 1").fetchone()[0]
    user_id = conn.execute("SELECT user_id FROM users LIMIT 1").fetchone()[0]

    file_id = str(uuid.uuid4())
    source_name = "synthetic.dlis"
    source_path = os.path.join(project_path, source_name)
    with open(source_path, "wb") as handle:
        handle.write(b"synthetic placeholder: the cache is pre-built")
    conn.execute(
        "INSERT INTO vault_files (file_id, project_id, well_id, file_name, file_path, "
        "file_type, file_size_bytes, checksum_sha256, date_loaded, loaded_by, is_verified) "
        "VALUES (?, ?, ?, ?, ?, 'dlis', ?, ?, CURRENT_TIMESTAMP, ?, TRUE)",
        [
            file_id, project["project_id"], well_id, source_name, source_name,
            os.path.getsize(source_path), "0" * 64, user_id,
        ],
    )

    cache = build_cache(os.path.join(project_path, "acoustic_cache", file_id))
    # Make the cache look current so no route tries to parse the placeholder.
    manifest = read_manifest(cache)
    manifest["source"].update(_stat_fingerprint(source_path))
    manifest["source"]["file_name"] = source_name
    _write_manifest(cache, manifest)

    return {
        "client": workflow_client,
        "file_id": file_id,
        "well_id": str(well_id),
        "project_path": project_path,
        "cache_dir": cache,
    }


# --------------------------------------------------------------------------
# Inspect / upload
# --------------------------------------------------------------------------


def test_inspect_upload_stores_and_describes_a_dlis(sonic_project, tmp_path) -> None:
    from tests.dlis_fixture_files import write_dlis

    path = write_dlis(tmp_path / "plain.dlis")
    payload = base64.b64encode(open(path, "rb").read()).decode("ascii")

    response = sonic_project["client"].post(
        "/sonic/inspect-upload", json={"filename": "plain.dlis", "content_b64": payload}
    )
    body = response.json()

    assert response.status_code == 200, body
    assert body["file_type"] == "dlis"
    assert body["temp_id"].startswith("upl_")
    assert body["suggested_frame"] == "TEST-FRAME"
    assert body["suggested_waveform_channel"] is None
    assert body["cached"] is False
    assert os.path.isfile(
        os.path.join(sonic_project["project_path"], "acoustic_cache", "_uploads",
                     body["temp_id"], "plain.dlis")
    )


def test_inspect_upload_rejects_bad_base64(sonic_project) -> None:
    response = sonic_project["client"].post(
        "/sonic/inspect-upload", json={"filename": "x.dlis", "content_b64": "not base64!!"}
    )
    assert response.status_code == 400
    assert "base64" in response.json()["detail"]


def test_inspect_unknown_vault_file(sonic_project) -> None:
    response = sonic_project["client"].post(
        "/sonic/inspect", json={"vaultFileId": "does-not-exist"}
    )
    assert response.status_code == 400
    assert "not found" in response.json()["detail"]


def test_inspect_requires_a_source(sonic_project) -> None:
    response = sonic_project["client"].post("/sonic/inspect", json={})
    assert response.status_code == 400


# --------------------------------------------------------------------------
# Cache-backed payloads
# --------------------------------------------------------------------------


def test_waveform_info_reports_cached_geometry(sonic_project) -> None:
    response = sonic_project["client"].post(
        "/sonic/waveform-info", json={"vaultFileId": sonic_project["file_id"]}
    )
    body = response.json()
    assert response.status_code == 200, body
    assert body["n_levels"] == 8
    assert body["n_receivers"] == 13
    assert body["n_samples"] == 512
    assert body["well_id"] == sonic_project["well_id"]
    assert body["vendor_channels"] == ["dtco"]


def test_section_returns_raw_gathers(sonic_project) -> None:
    fixture = synthetic_fixture()
    response = sonic_project["client"].post(
        "/sonic/section",
        json={"vaultFileId": sonic_project["file_id"], "depth": float(fixture["depth_m"][3]), "nDepths": 3},
    )
    body = response.json()
    assert response.status_code == 200, body
    assert body["index"] == 3
    assert body["n_receivers"] == 13
    assert body["dt_us"] == pytest.approx(10.0)
    assert len(body["depth_m"]) == 3

    traces = _decode(body["traces"])
    assert traces.shape == (3, 13, 512)
    assert np.array_equal(traces, np.asarray(fixture["raw"][2:5], dtype=np.float32))


def test_section_align_is_bounded(sonic_project) -> None:
    fixture = synthetic_fixture()
    response = sonic_project["client"].post(
        "/sonic/section",
        json={
            "vaultFileId": sonic_project["file_id"],
            "depth": float(fixture["depth_m"][4]),
            "nDepths": 5,
            "align": True,
        },
    )
    assert response.status_code == 200, response.json()
    traces = _decode(response.json()["traces"])
    assert traces.shape == (5, 13, 512)
    assert np.isfinite(traces).all()


def test_section_clamps_to_the_log_range(sonic_project) -> None:
    fixture = synthetic_fixture()
    response = sonic_project["client"].post(
        "/sonic/section",
        json={"vaultFileId": sonic_project["file_id"], "depth": float(fixture["depth_m"][0]), "nDepths": 7},
    )
    body = response.json()
    assert response.status_code == 200, body
    assert body["index"] == 0
    assert len(body["depth_m"]) == 7


def test_map_returns_the_full_grid(sonic_project) -> None:
    fixture = synthetic_fixture()
    response = sonic_project["client"].post(
        "/sonic/map",
        json={"vaultFileId": sonic_project["file_id"], "depth": float(fixture["depth_m"][2]), "mode": "R"},
    )
    body = response.json()
    assert response.status_code == 200, body
    assert len(body["slowness"]) == 236
    assert len(body["times"]) == 44
    coherence = _decode(body["map"])
    # Time on Y, slowness on X: 44 x 236, ready for a row-major image.
    assert coherence.shape == (44, 236)
    assert 0.0 <= float(coherence.max()) <= 1.0001


def test_map_transmitter_mode_stacks_the_window(sonic_project) -> None:
    fixture = synthetic_fixture()
    response = sonic_project["client"].post(
        "/sonic/map",
        json={"vaultFileId": sonic_project["file_id"], "depth": float(fixture["depth_m"][4]), "mode": "T"},
    )
    assert response.status_code == 200, response.json()
    assert _decode(response.json()["map"]).shape == (44, 236)


def test_map_rejects_an_unknown_mode(sonic_project) -> None:
    fixture = synthetic_fixture()
    response = sonic_project["client"].post(
        "/sonic/map",
        json={"vaultFileId": sonic_project["file_id"], "depth": float(fixture["depth_m"][1]), "mode": "Q"},
    )
    assert response.status_code == 400


def test_vendor_returns_curves_with_none_for_nulls(sonic_project) -> None:
    response = sonic_project["client"].post(
        "/sonic/vendor", json={"vaultFileId": sonic_project["file_id"]}
    )
    body = response.json()
    assert response.status_code == 200, body
    assert body["unit"] == "us/ft"
    assert set(body["curves"]) == {"dtco"}
    assert body["curves"]["dtco"][4] is None
    assert len(body["depth_m"]) == 8


def test_cache_delete_then_reopen_rebuilds(sonic_project) -> None:
    response = sonic_project["client"].post(
        "/sonic/cache/delete", json={"vaultFileId": sonic_project["file_id"]}
    )
    assert response.status_code == 200
    assert os.listdir(sonic_project["cache_dir"]) == []

    # The placeholder is not a real DLIS, so reopening must fail loudly rather
    # than serve a stale cache.
    second = sonic_project["client"].post(
        "/sonic/waveform-info", json={"vaultFileId": sonic_project["file_id"]}
    )
    assert second.status_code == 400


# --------------------------------------------------------------------------
# Runs
# --------------------------------------------------------------------------


def test_run_lifecycle_projection_and_picks(sonic_project) -> None:
    fixture = synthetic_fixture()
    response = sonic_project["client"].post(
        "/sonic/run",
        json={
            "vaultFileId": sonic_project["file_id"],
            "mode": "RT",
            "wellId": sonic_project["well_id"],
            "writeCurves": False,
        },
    )
    body = response.json()
    assert response.status_code == 200, body
    job_id = body["job_id"]
    assert body["wrote_curves"] is False

    status = _wait(sonic_project["client"], job_id)
    assert status["status"] == "done", status
    assert status["summary"]["modes"]["R"]["p_accepted"] == 8
    assert status["summary"]["modes"]["T"]["p_accepted"] == 8

    projection = sonic_project["client"].get(
        f"/sonic/job/{job_id}/projection", params={"mode": "R", "max_rows": 8}
    )
    payload = projection.json()
    assert projection.status_code == 200, payload
    assert payload["shape"] == [8, 236]
    assert len(base64.b64decode(payload["values_b64"])) == 8 * 236
    assert max(payload["depth_m"]) <= float(fixture["depth_m"][-1]) + 1e-6

    picks = sonic_project["client"].get(
        f"/sonic/job/{job_id}/picks", params={"mode": "R"}
    ).json()
    assert picks["count"] == 8
    assert sum(1 for value in picks["P"] if value is not None) == 8
    assert all(value is None for value in picks["S"])

    jobs = sonic_project["client"].get("/sonic/jobs").json()["jobs"]
    assert any(job["job_id"] == job_id for job in jobs)

    # Curves are written on demand, not at submit time.
    assert sonic_project["client"].get(f"/sonic/job/{job_id}").json()["curves"] == []

    commit = sonic_project["client"].post(
        f"/sonic/job/{job_id}/commit",
        json={"wellId": sonic_project["well_id"], "datasetName": "Sonic STC Lab"},
    )
    committed = commit.json()
    assert commit.status_code == 200, committed
    assert len(committed["curves"]) == 14
    assert committed["curves"][0]["curve_name"].startswith("STC_")

    conn = get_db.get_connection()
    datasets = conn.execute(
        "SELECT COUNT(DISTINCT dataset_id) FROM curves WHERE curve_name LIKE 'STC%'"
    ).fetchone()[0]
    assert datasets == 1
    names = {
        row[0]
        for row in conn.execute(
            "SELECT curve_name FROM curves WHERE curve_name LIKE 'STC%'"
        ).fetchall()
    }
    assert "STC_P_R" in names and "STC_RT_FLAG" in names


def test_run_rejects_an_inverted_window(sonic_project) -> None:
    response = sonic_project["client"].post(
        "/sonic/run",
        json={"vaultFileId": sonic_project["file_id"], "depthFrom": 200.0, "depthTo": 100.0},
    )
    assert response.status_code == 400
    assert "inverted" in response.json()["detail"]


def test_job_endpoints_404_for_unknown_ids(sonic_project) -> None:
    client = sonic_project["client"]
    assert client.get("/sonic/job/acj_missing").status_code == 404
    assert client.post("/sonic/job/acj_missing/cancel").status_code == 404
    assert client.get("/sonic/job/acj_missing/projection").status_code == 404


def test_projection_of_an_unfinished_job_is_409(monkeypatch, sonic_project) -> None:
    from services import acoustic_jobs

    job = acoustic_jobs.Job(
        job_id="acj_running",
        cache_dir=sonic_project["cache_dir"],
        params=acoustic_jobs.STCParams(),
        mode="RT",
        depth_range=None,
    )
    with acoustic_jobs._LOCK:
        acoustic_jobs._JOBS["acj_running"] = job
    try:
        response = sonic_project["client"].get("/sonic/job/acj_running/projection")
        assert response.status_code == 409
    finally:
        acoustic_jobs.forget("acj_running")


# --------------------------------------------------------------------------
# Helpers
# --------------------------------------------------------------------------


def _decode(payload: dict) -> np.ndarray:
    raw = base64.b64decode(payload["data_b64"])
    return np.frombuffer(raw, dtype=np.dtype(payload["dtype"])).reshape(payload["shape"])


def _wait(client, job_id: str, timeout: float = 60.0) -> dict:
    deadline = time.time() + timeout
    while time.time() < deadline:
        body = client.get(f"/sonic/job/{job_id}").json()
        if body["status"] in ("done", "error", "cancelled"):
            return body
        time.sleep(0.2)
    raise AssertionError(f"job {job_id} did not finish within {timeout}s")
