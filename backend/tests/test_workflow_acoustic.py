"""Acoustic service and workflow-node tests.

The compute kernel is gated by the fixtures in
``test_petrophysics_acoustic_fixtures.py``; these tests cover the plumbing —
parameter whitelisting, curve shaping, projection encoding, and both workflow
nodes end to end against a real project database.
"""
from __future__ import annotations

import base64
import os
import shutil
import uuid
from pathlib import Path

import duckdb
import numpy as np
import pytest

from petrophysics.acoustic import (
    SONICSCANNER_SP_M,
    AcousticGeometry,
    MstcWaveformSet,
    STCEngine,
    STCParams,
    gather_mstc_stack,
)
from services import acoustic_jobs
from services import workflow_acoustic as svc
from services.acoustic_store import load_cache
from tests.acoustic_fixtures import build_cache, synthetic_fixture
from tests.workflow_fixtures import workflow_template_project  # noqa: F401

# --------------------------------------------------------------------------
# Fixtures
# --------------------------------------------------------------------------


@pytest.fixture
def cache_dir(tmp_path: Path) -> str:
    return build_cache(str(tmp_path / "acoustic_cache"), with_vendor=True)


@pytest.fixture
def cache(cache_dir: str):
    return load_cache(cache_dir)


@pytest.fixture
def acoustic_project(tmp_path: Path, workflow_template_project) -> dict:
    """A copy of the workflow template project with a known well."""
    path = tmp_path / "acoustic_project"
    path.mkdir()
    db_path = path / "project.duckdb"
    shutil.copy2(workflow_template_project["db_path"], db_path)
    conn = duckdb.connect(str(db_path))
    well_id = conn.execute("SELECT well_id FROM wells ORDER BY well_name LIMIT 1").fetchone()[0]
    well_name = conn.execute(
        "SELECT well_name FROM wells WHERE well_id = ?", [well_id]
    ).fetchone()[0]
    yield {"conn": conn, "well_id": str(well_id), "well_name": well_name, "path": str(path)}
    conn.close()


# --------------------------------------------------------------------------
# Parameter whitelist
# --------------------------------------------------------------------------


def test_params_from_config_applies_known_fields() -> None:
    params = svc.params_from_config(
        {"coh_thr": "0.5", "nrsa": "5", "filt_len": 41, "win_us": 300, "unknown": 1}
    )
    assert params.coh_thr == pytest.approx(0.5)
    assert params.nrsa == 5
    assert params.filt_len == 41
    assert params.win_us == pytest.approx(300.0)
    assert not hasattr(params, "unknown")


def test_params_from_config_ignores_none_values() -> None:
    assert svc.params_from_config({"coh_thr": None}) == STCParams()


def test_params_from_config_rejects_non_numeric() -> None:
    with pytest.raises(ValueError, match="must be a number"):
        svc.params_from_config({"coh_thr": "high"})


def test_params_from_config_empty_is_the_documented_default() -> None:
    assert svc.params_from_config(None) == STCParams()
    assert svc.params_from_config({}) == STCParams()


def test_params_from_config_reads_the_transmitter_level_choice() -> None:
    """The transmitter stack level count arrives as its camelCase alias."""
    params = svc.params_from_config({"nshots": 5, "nshotsLevels": None})
    assert params.nshots == 5
    with pytest.raises(ValueError, match="must be a number"):
        svc.params_from_config({"nshots": "five"})


# --------------------------------------------------------------------------
# Run
# --------------------------------------------------------------------------


def test_run_receiver_mode_uses_the_full_figure_54_square_stack(cache) -> None:
    """R averages seven moving seven-receiver maps: 49 trace measurements."""
    run = svc.run_stc(cache, STCParams(), "R", None)
    engine = STCEngine(cache.geometry(), STCParams())
    volume = MstcWaveformSet(cache.waveforms, cache.depth_m, cache.sp_m)
    stack = gather_mstc_stack(volume, "R", 7, 4, depth_index=3)
    maps = [
        engine.stc_map(engine.filter_gather(gather.matrix), 0, 7, gather.relative_offsets_ft)
        for gather in stack.gathers
    ]
    expected, tau = svc.reduce_map(
        np.mean(np.stack(maps, axis=0), axis=0).astype(np.float32), engine.inband
    )
    assert np.array_equal(run["R"]["profile"][3], expected.astype(np.float32))
    assert np.array_equal(run["R"]["tau"][3], tau)
    assert run["R"]["depth_m"][3] == pytest.approx(stack.z_out_m)
    assert run["T"] is None
    assert run["summary"]["modes"].keys() == {"R"}


def test_run_transmitter_mode_uses_the_full_figure_55_square_stack(cache) -> None:
    """T averages the full NRSA² moving receiver/transmitter acquisition."""
    run = svc.run_stc(cache, STCParams(nrsa=3, nshots=1), "T", None)
    assert run["R"] is None
    engine = STCEngine(cache.geometry(), STCParams(nrsa=3, nshots=1))
    volume = MstcWaveformSet(cache.waveforms, cache.depth_m, cache.sp_m)
    stack = gather_mstc_stack(volume, "T", 3, 6, depth_index=3)
    maps = [
        engine.stc_map(engine.filter_gather(gather.matrix), 0, 3, gather.relative_offsets_ft)
        for gather in stack.gathers
    ]
    expected, tau = svc.reduce_map(
        np.mean(np.stack(maps, axis=0), axis=0).astype(np.float32), engine.inband
    )
    assert np.array_equal(run["T"]["profile"][3], expected.astype(np.float32))
    assert np.array_equal(run["T"]["tau"][3], tau)
    assert run["T"]["depth_m"][3] == pytest.approx(stack.z_out_m)
    assert np.array_equal(run["T"]["valid"], np.array([False, True, True, True, True, True, True, False]))


def test_run_depth_window_uses_global_indices(cache) -> None:
    depth = np.asarray(cache.depth_m)
    lo, hi = 2, 6
    run = svc.run_stc(cache, STCParams(), "R", (float(depth[lo]), float(depth[hi - 1])))
    assert run["depth_index"] == (lo, hi)
    assert np.array_equal(run["depth_m"], depth[lo:hi])
    valid = np.isfinite(run["R"]["picks"]["P"])
    assert np.all(np.diff(run["R"]["depth_m"][valid]) > 0)
    assert run["R"]["depth_m"][valid][0] != pytest.approx(float(depth[lo]))


def test_run_uses_nrsa_for_both_modes_and_ignores_legacy_nshots(cache) -> None:
    """Changing NRSA changes both figures; stale nshots cannot change either."""
    seven = svc.run_stc(cache, STCParams(nrsa=7, nshots=1), "RT", None)
    three = svc.run_stc(cache, STCParams(nrsa=3, nshots=13), "RT", None)
    seven_legacy = svc.run_stc(cache, STCParams(nrsa=7, nshots=13), "RT", None)
    assert not np.array_equal(seven["R"]["profile"], three["R"]["profile"])
    assert not np.array_equal(seven["T"]["profile"], three["T"]["profile"])
    assert np.array_equal(seven["R"]["profile"], seven_legacy["R"]["profile"], equal_nan=True)
    assert np.array_equal(seven["T"]["profile"], seven_legacy["T"]["profile"], equal_nan=True)


def test_run_receiver_subarray_levels_are_user_set(cache) -> None:
    """NRSA is the user's FIG-54 subarray choice: any odd count in 3–13."""
    run5 = svc.run_stc(cache, STCParams(nrsa=5), "R", None)
    run7 = svc.run_stc(cache, STCParams(), "R", None)
    assert not np.array_equal(run5["R"]["profile"], run7["R"]["profile"])
    assert run5["summary"]["modes"]["R"]["p_accepted"] > 0




def test_run_rejects_an_empty_window(cache) -> None:
    with pytest.raises(ValueError, match="no log levels"):
        svc.run_stc(cache, STCParams(), "RT", (1e9, 1e9 + 1))


def test_run_rejects_an_unknown_mode(cache) -> None:
    with pytest.raises(ValueError, match="Unknown STC mode"):
        svc.run_stc(cache, STCParams(), "Q", None)


def test_run_reports_cancellation(cache) -> None:
    import threading

    event = threading.Event()
    event.set()
    with pytest.raises(svc.AcousticCancelled):
        svc.run_stc(cache, STCParams(), "R", None, cancel=event)


def test_run_summary_counts_and_vendor_comparison(cache) -> None:
    run = svc.run_stc(cache, STCParams(), "RT", None)
    summary = run["summary"]
    assert summary["n_levels"] == cache.n_levels
    assert summary["depth_min_m"] == pytest.approx(float(cache.depth_m[0]))
    assert summary["modes"]["R"]["p_accepted"] > 0
    assert summary["modes"]["T"]["transmitter_estimate_coverage"] == pytest.approx(0.25)
    assert isinstance(summary["vendor"], dict)
    assert summary["rt_agreement"]["compared"] >= 0


def test_run_progress_reports_monotonically(cache) -> None:
    seen: list[float] = []
    svc.run_stc(cache, STCParams(), "R", None, progress=lambda f, _m: seen.append(f), progress_every=2)
    assert seen
    assert seen == sorted(seen)
    assert seen[-1] == pytest.approx(1.0)


# --------------------------------------------------------------------------
# Curve shaping
# --------------------------------------------------------------------------


def test_curve_dicts_cover_both_modes_and_qc(cache) -> None:
    run = svc.run_stc(cache, STCParams(), "RT", None)
    curves = svc.curve_dicts(run, "well-1")
    names = [curve["curve_name"] for curve in curves]
    assert len(curves) == 14
    assert "STC_P_R" in names and "STC_P_T" in names
    assert "STC_RT_DIFF" in names and "STC_RT_FLAG" in names

    by_name = {curve["curve_name"]: curve for curve in curves}
    assert by_name["STC_P_R"]["measurement"] == "sonic_dt"
    assert by_name["STC_P_R"]["unit"] == "us/ft"
    assert by_name["STC_S_R"]["measurement"] == "sonic_dts"
    assert by_name["STC_P_COH_R"]["measurement"] is None
    assert by_name["STC_P_TAU_R"]["unit"] == "us"
    assert by_name["STC_RT_FLAG"]["measurement"] is None


def test_curve_dicts_encode_nan_as_none(cache) -> None:
    run = svc.run_stc(cache, STCParams(), "RT", None)
    curves = svc.curve_dicts(run, "well-1")
    for curve in curves:
        assert all(value is None or isinstance(value, float) for value in curve["value"])
    shear = next(c for c in curves if c["curve_name"] == "STC_S_R")
    assert any(value is None for value in shear["value"])


def test_curve_dicts_require_a_well(cache) -> None:
    run = svc.run_stc(cache, STCParams(), "R", None)
    with pytest.raises(ValueError, match="no well assigned"):
        svc.curve_dicts(run, "")


def test_curve_dicts_prefix_and_qc_toggle(cache) -> None:
    run = svc.run_stc(cache, STCParams(), "R", None)
    curves = svc.curve_dicts(run, "well-1", prefix="LAB_", include_qc=False)
    assert [c["curve_name"] for c in curves] == ["LAB_STC_P_R", "LAB_STC_S_R"]


def test_curve_names_for_mode(cache) -> None:
    assert svc.curve_names_for_mode("R") == [
        "STC_P_R", "STC_P_COH_R", "STC_P_TAU_R", "STC_S_R", "STC_S_COH_R", "STC_S_TAU_R",
    ]
    assert len(svc.curve_names_for_mode("RT")) == 12


# --------------------------------------------------------------------------
# Curve persistence: same dataset, SONIC_LAB group
# --------------------------------------------------------------------------


def test_persist_curves_into_the_source_dataset_under_sonic_lab(cache, acoustic_project) -> None:
    """Database-source runs keep their outputs in the dataset the waveforms
    came from, tagged with the SONIC_LAB browser group."""
    conn = acoustic_project["conn"]
    well_id = acoustic_project["well_id"]
    run = svc.run_stc(cache, STCParams(), "R", None)

    written = svc.persist_curves(conn, run, well_id, {"dataset_id": _source_dataset_id(conn, well_id)})

    assert written
    rows = conn.execute(
        "SELECT DISTINCT c.dataset_id, c.curve_group FROM curves c"
        " WHERE c.curve_name LIKE 'STC%' AND c.is_active = TRUE"
    ).fetchall()
    assert rows == [(_source_dataset_id(conn, well_id), svc.SONIC_LAB_GROUP)]


def test_persist_curves_group_outputs_even_without_a_source_dataset(cache, acoustic_project) -> None:
    """File/upload sources have no source dataset: the get-or-create dataset
    is used, and the outputs still land in the SONIC_LAB group."""
    conn = acoustic_project["conn"]
    well_id = acoustic_project["well_id"]
    run = svc.run_stc(cache, STCParams(), "R", None)

    written = svc.persist_curves(conn, run, well_id, None)

    assert written
    groups = conn.execute(
        "SELECT DISTINCT c.curve_group FROM curves c"
        " WHERE c.curve_name LIKE 'STC%' AND c.is_active = TRUE"
    ).fetchall()
    assert groups == [(svc.SONIC_LAB_GROUP,)]
    dataset_name = conn.execute(
        "SELECT DISTINCT d.dataset_name FROM datasets d JOIN curves c"
        " ON c.dataset_id = d.dataset_id WHERE c.curve_name LIKE 'STC%'"
    ).fetchone()[0]
    assert dataset_name == "Sonic STC"


def test_persist_curves_rejects_a_dataset_from_another_well(cache, acoustic_project) -> None:
    conn = acoustic_project["conn"]
    other_well = conn.execute(
        "INSERT INTO wells (well_id, well_name, project_id, loaded_by, is_active)"
        " VALUES (?, 'Other Well', (SELECT project_id FROM wells WHERE well_id = ?),"
        " (SELECT loaded_by FROM wells WHERE well_id = ?), TRUE) RETURNING well_id",
        [str(uuid.uuid4()), acoustic_project["well_id"], acoustic_project["well_id"]],
    ).fetchone()[0]
    other_dataset = conn.execute(
        "INSERT INTO datasets (dataset_id, dataset_name, dataset_type, well_id,"
        " depth_type, loaded_by) VALUES (?, 'Foreign', 'las', ?, 'MD',"
        " (SELECT loaded_by FROM wells WHERE well_id = ?)) RETURNING dataset_id",
        [str(uuid.uuid4()), other_well, acoustic_project["well_id"]],
    ).fetchone()[0]
    run = svc.run_stc(cache, STCParams(), "R", None)

    with pytest.raises(ValueError, match="output dataset is not available"):
        svc.persist_curves(
            acoustic_project["conn"], run, acoustic_project["well_id"], {"dataset_id": other_dataset}
        )


def _source_dataset_id(conn, well_id: str) -> str:
    return str(conn.execute(
        "SELECT dataset_id FROM datasets WHERE well_id = ? AND is_active = TRUE"
        " ORDER BY dataset_name LIMIT 1",
        [well_id],
    ).fetchone()[0])


# --------------------------------------------------------------------------
# Projection encoding
# --------------------------------------------------------------------------


def test_downsample_profiles_keeps_the_peak() -> None:
    profile = np.zeros((100, 4), dtype=np.float32)
    profile[42, 2] = 0.9
    pooled, centres = svc.downsample_profiles(profile, 10)
    assert pooled.shape == (10, 4)
    assert pooled.max() == pytest.approx(0.9)
    # Row 42 belongs to the 40..49 bucket; max pooling must keep it visible.
    peak_row = int(np.argmax(pooled.max(axis=1)))
    assert centres[peak_row] == pytest.approx(44)


def test_downsample_profiles_is_a_noop_when_small() -> None:
    profile = np.arange(12, dtype=np.float32).reshape(3, 4)
    pooled, centres = svc.downsample_profiles(profile, 10)
    assert np.array_equal(pooled, profile)
    assert np.array_equal(centres, np.arange(3))


def test_projection_payload_round_trips(cache) -> None:
    run = svc.run_stc(cache, STCParams(), "RT", None)
    payload = svc.projection_payload(run, "R", max_rows=4)
    rows, columns = payload["shape"]
    assert rows == 4
    assert columns == run["slowness"].size
    assert payload["encoding"] == "uint8_base64"
    raw = base64.b64decode(payload["values_b64"])
    assert len(raw) == rows * columns
    valid = base64.b64decode(payload["valid_b64"])
    assert len(valid) == rows * columns
    assert len(payload["depth_m"]) == rows
    assert len(payload["slowness"]) == columns


def test_projection_payload_respects_a_depth_window(cache) -> None:
    run = svc.run_stc(cache, STCParams(), "R", None)
    depth = np.asarray(run["R"]["depth_m"])
    payload = svc.projection_payload(run, "R", max_rows=100, depth_window=(float(depth[2]), float(depth[5])))
    assert len(payload["depth_m"]) == 4
    assert payload["depth_m"][0] == pytest.approx(float(depth[2]))


def test_projection_payload_rejects_a_missing_mode(cache) -> None:
    run = svc.run_stc(cache, STCParams(), "R", None)
    with pytest.raises(ValueError, match="No T products"):
        svc.projection_payload(run, "T")


# --------------------------------------------------------------------------
# Job runner helpers
# --------------------------------------------------------------------------


def test_chunk_edges_cover_the_range_exactly() -> None:
    assert acoustic_jobs._chunk_edges(0, 10, 3) == [(0, 3), (3, 7), (7, 10)]
    assert acoustic_jobs._chunk_edges(5, 6, 4) == [(5, 6)]


def test_worker_count_falls_back_to_one_for_short_ranges() -> None:
    assert acoustic_jobs.worker_count(10) == 1
    assert acoustic_jobs.worker_count(5948) >= 2


def test_job_registry_reports_unknown_ids() -> None:
    with pytest.raises(KeyError):
        acoustic_jobs.status("acj_missing")


# --------------------------------------------------------------------------
# Acoustic Formatter source resolution
# --------------------------------------------------------------------------


def test_scope_wells_deduplicates_the_contract_rows() -> None:
    scope = {
        "resolved": [
            {"well_id": "w1", "well_name": "A", "dataset_id": "d1"},
            {"well_id": "w1", "well_name": "A", "dataset_id": "d2"},
            {"well_id": "w2", "well_name": "B"},
        ]
    }
    assert svc.scope_wells(scope) == [
        {"well_id": "w1", "well_name": "A"},
        {"well_id": "w2", "well_name": "B"},
    ]
    assert svc.scope_dataset_ids(scope) == {"d1", "d2"}


def test_scope_wells_accepts_a_legacy_single_well() -> None:
    assert svc.scope_wells({"well_id": "w1", "well_name": "A"}) == [
        {"well_id": "w1", "well_name": "A"}
    ]
    assert svc.scope_wells(None) == []


def _insert_vault_dlis(conn, project_path: str, name: str, well_id: str | None) -> str:
    file_id = str(uuid.uuid4())
    full_path = os.path.join(project_path, name)
    with open(full_path, "wb") as handle:
        handle.write(b"placeholder: source resolution never parses in this test")
    user_id = conn.execute("SELECT user_id FROM users LIMIT 1").fetchone()[0]
    conn.execute(
        "INSERT INTO vault_files (file_id, well_id, file_name, file_path, file_type, "
        "file_size_bytes, checksum_sha256, date_loaded, loaded_by, is_verified) "
        "VALUES (?, ?, ?, ?, 'dlis', ?, ?, CURRENT_TIMESTAMP, ?, TRUE)",
        [file_id, well_id, name, name, os.path.getsize(full_path), "0" * 64, user_id],
    )
    return file_id


def _insert_dataset(conn, well_id: str, name: str, source_file_id: str) -> str:
    dataset_id = str(uuid.uuid4())
    user_id = conn.execute("SELECT user_id FROM users LIMIT 1").fetchone()[0]
    conn.execute(
        "INSERT INTO datasets (dataset_id, well_id, dataset_name, dataset_type, "
        "source_file_id, date_loaded, depth_type, loaded_by) "
        "VALUES (?, ?, ?, 'DLIS', ?, CURRENT_TIMESTAMP, 'MD', ?)",
        [dataset_id, well_id, name, source_file_id, user_id],
    )
    return dataset_id


def test_sources_prefer_the_dataset_selected_in_scope(acoustic_project) -> None:
    conn = acoustic_project["conn"]
    well_id = acoustic_project["well_id"]
    project_path = acoustic_project["path"]

    plain = _insert_vault_dlis(conn, project_path, "plain.dlis", well_id)
    linked = _insert_vault_dlis(conn, project_path, "linked.dlis", well_id)
    selected = _insert_vault_dlis(conn, project_path, "selected.dlis", None)
    _insert_dataset(conn, well_id, "Raw DLIS (2)", linked)
    selected_dataset = _insert_dataset(conn, well_id, "Raw DLIS", selected)

    sources = svc.resolve_acoustic_sources(conn, project_path, well_id, {selected_dataset})
    assert [source["file_name"] for source in sources] == [
        "selected.dlis", "linked.dlis", "plain.dlis",
    ]
    assert sources[0]["dataset_name"] == "Raw DLIS"


def test_select_source_reports_every_rejected_file(acoustic_project) -> None:
    conn = acoustic_project["conn"]
    well = {"well_id": acoustic_project["well_id"], "well_name": acoustic_project["well_name"]}
    _insert_vault_dlis(conn, acoustic_project["path"], "not-really.dlis", well["well_id"])

    with pytest.raises(svc.AcousticStoreError) as excinfo:
        svc.select_acoustic_source(conn, acoustic_project["path"], well, {})

    message = str(excinfo.value)
    assert "not-really.dlis" in message
    assert "SonicScanner" in message


def test_select_source_requires_a_loaded_dlis(acoustic_project) -> None:
    well = {"well_id": acoustic_project["well_id"], "well_name": acoustic_project["well_name"]}
    with pytest.raises(svc.AcousticStoreError, match="No DLIS is loaded"):
        svc.select_acoustic_source(acoustic_project["conn"], acoustic_project["path"], well, {})


# --------------------------------------------------------------------------
# Workflow nodes
# --------------------------------------------------------------------------


def _scope(well_id: str, well_name: str) -> dict:
    return {
        "contract_version": "1.1",
        "resolved": [{"well_id": well_id, "well_name": well_name, "dataset_id": "ds-1"}],
    }


def test_execute_format_returns_a_json_safe_handle(monkeypatch, acoustic_project) -> None:
    from workflow.nodes import acoustic as node

    monkeypatch.setattr(node, "resolve_project", lambda _value=None: "/tmp/project")
    capability = {
        "supported": True,
        "family": "SonicScanner",
        "tool": {"name": "MAXS", "description": "Multimode Array Sonic Xmitter Sonde"},
        "frame": "60B",
        "channel": "WFA3_MONO",
        "waveform_channels": [{"name": "WFA3_MONO"}],
    }
    source = {
        "file_id": "abc",
        "file_name": "well.dlis",
        "dataset_id": "ds-1",
        "dataset_name": "Raw DLIS",
        "capability": capability,
        "considered": [{"file_name": "well.dlis", "supported": True}],
    }
    monkeypatch.setattr(node, "select_acoustic_source", lambda *args, **kwargs: source)
    extracted = {
        "cache_dir": "/tmp/project/acoustic_cache/abc",
        "file_id": "abc",
        "file_name": "well.dlis",
        "well_id": "vault-well",
        "manifest": {
            "frame": "60B",
            "waveform_channel": "WFA3_MONO",
            "depth_channel": "TDEP",
            "n_levels": 3,
            "n_receivers": 13,
            "n_samples": 512,
            "dt_us": 10.0,
            "depth_min_m": 100.0,
            "depth_max_m": 200.0,
            "vendor_channels": {"dtco": {}},
            "extract_seconds": 1.5,
        },
    }

    class FakeCache:
        def close(self) -> None:
            pass

    monkeypatch.setattr(
        node, "open_waveform_cache", lambda *args, **kwargs: (FakeCache(), extracted)
    )

    result = node.execute_format(
        acoustic_project["conn"],
        {},
        {"scope": _scope(acoustic_project["well_id"], acoustic_project["well_name"])},
        {},
    )
    import json

    json.dumps(result)  # the runner stores outputs as JSON
    assert result["waveform"]["n_levels"] == 3
    assert result["waveform"]["well_id"] == acoustic_project["well_id"]
    assert result["summary"]["tool_name"] == "MAXS"
    assert result["summary"]["tool_source"] == "metadata"
    assert result["summary"]["dataset_name"] == "Raw DLIS"
    assert result["summary"]["cache_dir"] == "/tmp/project/acoustic_cache/abc"


def test_execute_format_requires_a_scope() -> None:
    from workflow.nodes import acoustic as node

    with pytest.raises(ValueError, match="Connect a Scope node"):
        node.execute_format(None, {}, {}, {})


def test_execute_format_rejects_multiple_wells(acoustic_project) -> None:
    from workflow.nodes import acoustic as node

    scope = {
        "resolved": [
            {"well_id": "w1", "well_name": "A-1"},
            {"well_id": "w2", "well_name": "B-1"},
        ]
    }
    with pytest.raises(ValueError, match="one well at a time"):
        node.execute_format(acoustic_project["conn"], {}, {"scope": scope}, {})


def test_execute_stc_requires_a_waveform_input(acoustic_project) -> None:
    from workflow.nodes import acoustic as node

    with pytest.raises(ValueError, match="Connect an Acoustic Formatter"):
        node.execute_stc(acoustic_project["conn"], {}, {}, {})


def test_execute_stc_sync_writes_versioned_curves(acoustic_project, cache_dir) -> None:
    from workflow.nodes import acoustic as node

    conn = acoustic_project["conn"]
    handle = {
        "cache_dir": cache_dir,
        "well_id": acoustic_project["well_id"],
        "file_name": "synthetic.dlis",
        "depth_min_m": 0.0,
        "depth_max_m": 1.0,
    }
    outputs = node.execute_stc(
        conn,
        {"execution": "sync", "mode": "RT", "writeEnabled": True},
        {"waveform": handle},
        {},
    )

    assert outputs["summary"]["status"] == "done"
    assert outputs["summary"]["modes"]["R"]["p_accepted"] > 0
    assert outputs["slowness"]["curve_name"] == "STC_P_R"
    assert outputs["coherence"]["curve_name"] == "STC_P_COH_R"
    assert outputs["projection"]["kind"] == "acoustic_map"
    assert outputs["projection"]["n_levels"] == load_cache(cache_dir).n_levels

    names = [item["curve_name"] for item in outputs["summary"]["curves"]]
    assert "STC_P_R" in names and "STC_RT_FLAG" in names

    datasets = conn.execute(
        "SELECT COUNT(DISTINCT dataset_id) FROM curves WHERE curve_name LIKE 'STC%'"
    ).fetchone()[0]
    assert datasets == 1

    rows = conn.execute(
        "SELECT COUNT(*) FROM curves WHERE measurement = 'sonic_dt' AND is_active = TRUE"
    ).fetchone()[0]
    assert rows > 0

    points = conn.execute(
        "SELECT point_count FROM curves WHERE curve_name = 'STC_P_R'"
    ).fetchone()[0]
    assert points > 0


def test_execute_stc_sync_without_writing(acoustic_project, cache_dir) -> None:
    from workflow.nodes import acoustic as node

    conn = acoustic_project["conn"]
    handle = {"cache_dir": cache_dir, "well_id": acoustic_project["well_id"]}
    outputs = node.execute_stc(
        conn,
        {"execution": "sync", "mode": "R", "writeEnabled": False},
        {"waveform": handle},
        {},
    )
    assert outputs["summary"]["curves"] == []
    assert conn.execute("SELECT COUNT(*) FROM curves WHERE curve_name LIKE 'STC%'").fetchone()[0] == 0


def test_execute_stc_async_returns_a_handle(monkeypatch, acoustic_project, cache_dir) -> None:
    from workflow.nodes import acoustic as node

    monkeypatch.setattr(node.acoustic_jobs, "submit", lambda *a, **k: "acj_test123")
    handle = {"cache_dir": cache_dir, "well_id": acoustic_project["well_id"]}
    outputs = node.execute_stc(
        acoustic_project["conn"],
        {"execution": "async", "mode": "RT", "writeEnabled": True},
        {"waveform": handle},
        {},
    )
    assert outputs["slowness"] is None
    assert outputs["projection"]["job_id"] == "acj_test123"
    assert outputs["summary"]["status"] == "running"


def test_execute_stc_rejects_an_unknown_mode(acoustic_project, cache_dir) -> None:
    from workflow.nodes import acoustic as node

    handle = {"cache_dir": cache_dir, "well_id": acoustic_project["well_id"]}
    with pytest.raises(ValueError, match="Unknown STC mode"):
        node.execute_stc(
            acoustic_project["conn"],
            {"execution": "sync", "mode": "Q"},
            {"waveform": handle},
            {},
        )


def test_nodes_are_registered() -> None:
    from workflow.nodes import NODE_DEFS

    assert NODE_DEFS["acoustic_format"].inputs[0].type == "scope"
    assert NODE_DEFS["acoustic_format"].outputs[0].type == "acoustic_waveform"
    assert NODE_DEFS["acoustic_stc"].inputs[0].type == "acoustic_waveform"
    assert [port.id for port in NODE_DEFS["acoustic_stc"].outputs] == [
        "slowness", "coherence", "projection", "summary",
    ]


def test_engine_defaults_line_up_with_the_cache(cache) -> None:
    engine = STCEngine(cache.geometry(), STCParams())
    assert engine.geometry.n_samples == 512
    assert np.array_equal(engine.geometry.sp_m, np.asarray(SONICSCANNER_SP_M))
    assert engine.n_slowness == 236
    assert engine.n_times == 44


def test_curve_family_resolves_stc_names() -> None:
    from services.curve_family import resolve_family

    # The STC prefixes resolve before the alias table is consulted, so a
    # connection is not needed for them.
    assert resolve_family(None, "STC_P_R") == "SONIC_DTC"
    assert resolve_family(None, "STC_P_COH_T") == "SONIC_DTC"
    assert resolve_family(None, "STC_S_T") == "SONIC_DTS"
    assert resolve_family(None, "STC_S_TAU_R") == "SONIC_DTS"


# --------------------------------------------------------------------------
# Source resolution (vault file, upload, database dataset)
# --------------------------------------------------------------------------


def test_resolve_source_requires_exactly_one_source(acoustic_project) -> None:
    from services.acoustic_store import AcousticStoreError

    with pytest.raises(AcousticStoreError, match="Choose one waveform source"):
        svc.resolve_source(
            acoustic_project["conn"],
            acoustic_project["path"],
            vault_file_id="file-1",
            dataset_id="dataset-1",
        )
    with pytest.raises(AcousticStoreError, match="Choose a waveform source"):
        svc.resolve_source(acoustic_project["conn"], acoustic_project["path"])


def test_resolve_dataset_source_names_the_stored_dataset(acoustic_project) -> None:
    conn = acoustic_project["conn"]
    dataset_id, dataset_name = conn.execute(
        "SELECT dataset_id, dataset_name FROM datasets LIMIT 1"
    ).fetchone()

    source = svc.resolve_dataset_source(conn, str(dataset_id))

    assert source["source_kind"] == "database"
    assert source["dataset_id"] == str(dataset_id)
    assert source["well_id"] == acoustic_project["well_id"]
    assert source["well_name"] == acoustic_project["well_name"]
    assert source["file_name"] == dataset_name
    assert source["path"] is None
    assert source["source_kind"] == "database"


def test_resolve_dataset_source_rejects_an_unknown_dataset(acoustic_project) -> None:
    from services.acoustic_store import AcousticStoreError

    with pytest.raises(AcousticStoreError, match="not in the open project"):
        svc.resolve_dataset_source(acoustic_project["conn"], "missing-dataset")
