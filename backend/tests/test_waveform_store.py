"""Waveform store tests: compact casts, blob round trips, and the lab bridge.

Runs against a real DuckDB connection (persistence behavior) with schema from
init_schema, plus pure cast-rule checks. The 3D (levels, receivers, samples)
rows the Sonic Lab bridge needs are inserted directly: dliswriter can only
emit flat 2D sample rows, so the DLIS-fixture commit tests cover the flat
shapes and these cover the trace-array contract.
"""
from __future__ import annotations

import uuid
from types import SimpleNamespace

import duckdb
import numpy as np
import pytest

from services import waveform_lab
from services import waveform_store as store
from services.acoustic_store import AcousticStoreError


@pytest.fixture
def project(tmp_path):
    """Real DuckDB project DB: schema, one ft-unit project, one DLIS dataset."""
    from database.schema import init_schema

    connection = duckdb.connect(str(tmp_path / "project.duckdb"))
    init_schema(connection, lightweight=True)
    user_id = str(uuid.uuid4())
    connection.execute(
        "INSERT INTO users (user_id, username, machine_name, role)"
        " VALUES (?, 'tester', 'test-machine', 'admin')",
        [user_id],
    )
    # Project unit system 'ft': the bridge must convert depths to metres.
    project_id = str(uuid.uuid4())
    connection.execute(
        "INSERT INTO projects (project_id, project_name, coordinate_system,"
        " depth_reference, unit_system, created_by, software_version)"
        " VALUES (?, 'WF Project', 'EPSG:4326', 'KB', 'ft', ?, '0.1.0')",
        [project_id, user_id],
    )
    well_id = str(uuid.uuid4())
    dataset_id = str(uuid.uuid4())
    connection.execute(
        "INSERT INTO wells (well_id, project_id, well_name, loaded_by)"
        " VALUES (?, (SELECT project_id FROM projects), 'WF-WELL', ?)",
        [well_id, user_id],
    )
    connection.execute(
        "INSERT INTO datasets (dataset_id, well_id, dataset_name, dataset_type,"
        " depth_type, loaded_by)"
        " VALUES (?, ?, '60B', 'DLIS', 'MD', ?)",
        [dataset_id, well_id, user_id],
    )
    return SimpleNamespace(
        db=connection,
        project_id=project_id,
        dataset_id=dataset_id,
        well_id=well_id,
        user_id=user_id,
    )


def _channel(name: str, values: np.ndarray) -> dict:
    return {
        "mnemonic_original": name,
        "mnemonic_standard": name,
        "unit_original": "",
        "description": f"{name} traces",
        "dimension": list(np.asarray(values).shape[1:]),
        "shape": list(np.asarray(values).shape),
        "values": values,
    }


def _insert(project, name: str, values: np.ndarray) -> None:
    depths = np.arange(values.shape[0], dtype=float) * 0.5 + 1000.0
    store.insert_waveform_channel(
        project.db,
        dataset_id=project.dataset_id,
        well_id=project.well_id,
        channel=store.prepare_waveform(_channel(name, values)),
        depths=depths,
        depths_original=depths,
        user_id=project.user_id,
    )


# --------------------------------------------------------------------------
# Compact casts
# --------------------------------------------------------------------------


def test_compact_waveform_keeps_int16_raw_counts_untouched():
    raw = np.array([[-3000, 0, 2999]], dtype=np.int16)
    values, dtype = store.compact_waveform(raw)
    assert dtype == "int16"
    assert values.dtype == np.int16
    assert np.array_equal(values, raw)


def test_compact_waveform_promotes_integers_that_overflow_int16():
    raw = np.array([[-40000, 40000]], dtype=np.int32)
    values, dtype = store.compact_waveform(raw)
    assert dtype == "int32"
    assert np.array_equal(values, raw)


def test_compact_waveform_rejects_values_beyond_int32_plainly():
    raw = np.array([[3 * 10**10]], dtype=np.int64)
    with pytest.raises(ValueError, match="int32"):
        store.compact_waveform(raw)


def test_compact_waveform_downcasts_floats_to_float32():
    raw = np.array([[1.5, -2.25]], dtype=np.float64)
    values, dtype = store.compact_waveform(raw)
    assert dtype == "float32"
    assert values.dtype == np.float32
    assert np.array_equal(values, raw.astype(np.float32))


# --------------------------------------------------------------------------
# Persistence round trip
# --------------------------------------------------------------------------


def test_insert_and_load_round_trip(project):
    depths = np.array([1000.0, 1000.5, 1001.0, 1001.5])
    traces = np.arange(4 * 3 * 16, dtype=np.int16).reshape(4, 3, 16)
    store.insert_waveform_channel(
        project.db,
        dataset_id=project.dataset_id,
        well_id=project.well_id,
        channel=store.prepare_waveform(_channel("WFA3_MONO", traces)),
        depths=depths,
        depths_original=depths / 0.3048,
        user_id=project.user_id,
    )

    listed = store.list_waveform_channels(project.db, project.dataset_id)
    assert len(listed) == 1
    assert listed[0]["channel_name"] == "WFA3_MONO"
    assert listed[0]["shape"] == [4, 3, 16]
    assert listed[0]["value_dtype"] == "int16"

    loaded = store.load_waveform_channel(project.db, project.dataset_id, "WFA3_MONO")
    assert loaded["n_levels"] == 4
    assert loaded["values"].dtype == np.int16
    assert np.array_equal(loaded["values"], traces)
    assert np.array_equal(loaded["depths"], depths)
    assert loaded["depths_original"] == pytest.approx((depths / 0.3048).tolist())
    # Decoded views are read-only by design, like the mmap'd vault cache.
    assert loaded["values"].flags.writeable is False


def test_insert_rejects_a_depth_count_mismatch(project):
    with pytest.raises(ValueError, match="depths"):
        store.insert_waveform_channel(
            project.db,
            dataset_id=project.dataset_id,
            well_id=project.well_id,
            channel=_channel("WFA3_MONO", np.zeros((4, 3, 16), dtype=np.int16)),
            depths=np.array([1.0, 2.0]),
            depths_original=np.array([1.0, 2.0]),
            user_id=project.user_id,
        )


def test_load_missing_channel_is_plain_english(project):
    with pytest.raises(LookupError, match="was not found"):
        store.load_waveform_channel(project.db, project.dataset_id, "NOPE")


# --------------------------------------------------------------------------
# Sonic Lab bridge
# --------------------------------------------------------------------------


def test_waveform_cache_from_dataset_builds_the_stc_contract(project):
    _insert(project, "WFA3_MONO", np.zeros((4, 3, 16), dtype=np.int16))
    cache = waveform_lab.waveform_cache_from_dataset(project.db, project.dataset_id)
    assert cache.n_levels == 4
    assert cache.n_receivers == 3
    assert cache.n_samples == 16
    assert cache.waveforms.shape == (4, 3, 16)
    assert cache.waveforms.dtype == np.int16
    assert cache.sp_m.size == 3
    # Project depths are feet; the STC contract is metres.
    assert cache.depth_m == pytest.approx(
        (np.arange(4, dtype=float) * 0.5 + 1000.0) * 0.3048
    )
    assert cache.geometry().n_samples == 16


def test_waveform_cache_prefers_the_monopole_channel(project):
    _insert(project, "WFA5_DIP", np.zeros((4, 3, 16), dtype=np.int16))
    _insert(project, "WFA3_MONO", np.zeros((4, 3, 16), dtype=np.int16))
    cache = waveform_lab.waveform_cache_from_dataset(project.db, project.dataset_id)
    assert cache.manifest["waveform_channel"] == "WFA3_MONO"
    named = waveform_lab.waveform_cache_from_dataset(
        project.db, project.dataset_id, channel_name="wfa5_dip"
    )
    assert named.manifest["waveform_channel"] == "WFA5_DIP"


def test_waveform_cache_unknown_channel_is_rejected_plainly(project):
    _insert(project, "WFA3_MONO", np.zeros((4, 3, 16), dtype=np.int16))
    with pytest.raises(AcousticStoreError, match="Available"):
        waveform_lab.waveform_cache_from_dataset(
            project.db, project.dataset_id, channel_name="NOPE"
        )


def test_waveform_cache_rejects_flat_channels(project):
    _insert(project, "FPAR", np.zeros((4, 32), dtype=np.int16))
    with pytest.raises(AcousticStoreError, match="trace array"):
        waveform_lab.waveform_cache_from_dataset(project.db, project.dataset_id)


def test_waveform_cache_without_channels_is_plain_english(project):
    with pytest.raises(AcousticStoreError, match="no waveform channels"):
        waveform_lab.waveform_cache_from_dataset(project.db, project.dataset_id)


def test_waveform_cache_rejects_a_single_receiver_gather(project):
    _insert(project, "WFA3_MONO", np.zeros((4, 1, 16), dtype=np.int16))
    with pytest.raises(AcousticStoreError, match="two receivers"):
        waveform_lab.waveform_cache_from_dataset(project.db, project.dataset_id)


# --------------------------------------------------------------------------
# Source listing (the lab picker contract)
# --------------------------------------------------------------------------


def test_list_waveform_sources_nests_wells_datasets_and_channels(project):
    _insert(project, "WFA3_MONO", np.zeros((4, 3, 16), dtype=np.int16))
    _insert(project, "FARR", np.zeros((4, 2), dtype=np.float32))

    payload = waveform_lab.list_waveform_sources(project.db)

    assert payload["project_id"] == project.project_id
    assert payload["unit_system"] == "ft"
    assert payload["stats"] == {
        "wells": 1,
        "datasets": 1,
        "channels": 2,
        "processable_channels": 1,
    }
    well = payload["wells"][0]
    assert well["well_name"] == "WF-WELL"
    dataset = well["datasets"][0]
    assert dataset["dataset_id"] == project.dataset_id
    assert dataset["default_channel"] == "WFA3_MONO"
    assert dataset["processable_channels"] == 1
    by_name = {item["channel_name"]: item for item in dataset["channels"]}
    assert by_name["WFA3_MONO"]["processable"] is True
    assert by_name["WFA3_MONO"]["n_receivers"] == 3
    assert by_name["WFA3_MONO"]["reason"] is None
    # Flat parameter arrays are listed so the picker can explain why they
    # cannot be processed, never silently hidden.
    assert by_name["FARR"]["processable"] is False
    assert by_name["FARR"]["n_receivers"] is None
    assert "needs" in by_name["FARR"]["reason"]


def test_list_waveform_sources_scopes_to_the_project(project):
    """A waveform row in another project must never leak into the picker."""
    _insert(project, "WFA3_MONO", np.zeros((4, 3, 16), dtype=np.int16))
    other_project = str(uuid.uuid4())
    other_well = str(uuid.uuid4())
    other_dataset = str(uuid.uuid4())
    project.db.execute(
        "INSERT INTO projects (project_id, project_name, coordinate_system,"
        " depth_reference, unit_system, created_by, software_version)"
        " VALUES (?, 'Other', 'EPSG:4326', 'KB', 'm', ?, '0.1.0')",
        [other_project, project.user_id],
    )
    project.db.execute(
        "INSERT INTO wells (well_id, project_id, well_name, loaded_by)"
        " VALUES (?, ?, 'OTHER-WELL', ?)",
        [other_well, other_project, project.user_id],
    )
    project.db.execute(
        "INSERT INTO datasets (dataset_id, well_id, dataset_name, dataset_type,"
        " depth_type, loaded_by) VALUES (?, ?, '60B', 'DLIS', 'MD', ?)",
        [other_dataset, other_well, project.user_id],
    )
    store.insert_waveform_channel(
        project.db,
        dataset_id=other_dataset,
        well_id=other_well,
        channel=store.prepare_waveform(
            _channel("WFA3_MONO", np.zeros((4, 3, 16), dtype=np.int16))
        ),
        depths=np.arange(4, dtype=float),
        depths_original=np.arange(4, dtype=float),
        user_id=project.user_id,
    )

    payload = waveform_lab.list_waveform_sources(project.db, project.project_id)
    assert [well["well_id"] for well in payload["wells"]] == [project.well_id]
    assert payload["stats"]["channels"] == 1
