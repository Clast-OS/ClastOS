"""Waveform cache tests: unit conventions, validation, and the mmap handle.

The DLIS-reading half is covered by the environment-gated test at the bottom.
Everything else runs against a cache directory built from the committed
synthetic fixture, so the suite stays fast and dependency-free.
"""
from __future__ import annotations

import json
import os

import numpy as np
import pytest

from petrophysics.acoustic.params import SONICSCANNER_SP_M
from services import acoustic_store as store
from tests.acoustic_fixtures import build_cache, synthetic_fixture

# --------------------------------------------------------------------------
# Units and geometry
# --------------------------------------------------------------------------


def test_depth_factors_keep_the_two_step_multiply() -> None:
    """`0.1 in` must be applied as *0.1 then *0.0254, matching the reference."""
    factors, text = store.depth_factors_from_units("0.1 in")
    assert text == "0.1 in"
    assert factors == [0.1, 0.0254]


def test_depth_conversion_matches_the_reference_operation_order() -> None:
    """The reference writes ``raw * 0.1 * 0.0254``; both steps must be kept."""
    raw = np.arange(27_558_492, 27_558_492 + 1000 * 7, 7, dtype=np.float64)
    assert np.array_equal(
        store._apply_factors(raw, [0.1, 0.0254]), raw * 0.1 * 0.0254
    )
    # The collapsed scale is a different number in the last bit for many inputs,
    # which is exactly why the factors are stored as a list.
    collapsed = raw * (0.1 * 0.0254)
    assert not np.array_equal(raw * 0.1 * 0.0254, collapsed)


@pytest.mark.parametrize(
    "units,expected",
    [
        ("m", [1.0]),
        ("ft", [0.3048]),
        ("in", [0.0254]),
        ("cm", [0.01]),
        ("MM", [0.001]),
    ],
)
def test_depth_factors_single_unit(units: str, expected: list[float]) -> None:
    factors, _ = store.depth_factors_from_units(units)
    assert factors == expected


def test_depth_factors_unknown_unit_falls_back_to_sonicscanner() -> None:
    factors, text = store.depth_factors_from_units("furlong")
    assert factors == [0.1, 0.0254]
    assert text == "furlong"


def test_default_sp_m_uses_the_vendor_table_for_thirteen_receivers() -> None:
    assert np.array_equal(store.default_sp_m(13), np.asarray(SONICSCANNER_SP_M))


def test_default_sp_m_generalises_with_the_same_pitch() -> None:
    offsets = store.default_sp_m(7)
    assert offsets.shape == (7,)
    assert offsets[-1] == pytest.approx(SONICSCANNER_SP_M[-1])
    assert np.diff(offsets) == pytest.approx(np.full(6, -0.1524))


def test_cache_dir_sanitises_the_key() -> None:
    path = store.cache_dir("/projects/x", "../weird key/../id")
    segment = os.path.basename(path)
    assert os.path.dirname(path) == "/projects/x/acoustic_cache"
    assert "/" not in segment and "\\" not in segment
    assert ".." not in segment
    assert segment.startswith("weird_key") and segment.endswith("id")


def test_cache_dir_never_returns_an_empty_segment(tmp_path) -> None:
    path = store.cache_dir(str(tmp_path), "///")
    assert os.path.basename(path) == "source"


# --------------------------------------------------------------------------
# Manifest validation
# --------------------------------------------------------------------------


def test_read_manifest_returns_none_when_missing(tmp_path) -> None:
    assert store.read_manifest(str(tmp_path)) is None


def test_read_manifest_rejects_a_future_schema(tmp_path) -> None:
    payload = {"schema_version": 999}
    (tmp_path / "manifest.json").write_text(json.dumps(payload), encoding="utf-8")
    assert store.read_manifest(str(tmp_path)) is None


def test_read_manifest_rejects_broken_json(tmp_path) -> None:
    (tmp_path / "manifest.json").write_text("{not json", encoding="utf-8")
    assert store.read_manifest(str(tmp_path)) is None


def test_cache_is_current_requires_matching_stat(tmp_path) -> None:
    cache = build_cache(str(tmp_path / "cache"))
    source = tmp_path / "source.dlis"
    source.write_bytes(b"abc")
    stat = source.stat()

    manifest = store.read_manifest(cache)
    manifest["source"]["size"] = stat.st_size
    manifest["source"]["mtime_ns"] = stat.st_mtime_ns
    store._write_manifest(cache, manifest)

    assert store.cache_is_current(cache, str(source)) is True

    manifest["source"]["mtime_ns"] = stat.st_mtime_ns - 1
    store._write_manifest(cache, manifest)
    assert store.cache_is_current(cache, str(source)) is False


def test_cache_is_current_detects_missing_arrays(tmp_path) -> None:
    cache = build_cache(str(tmp_path / "cache"))
    source = tmp_path / "source.dlis"
    source.write_bytes(b"abc")
    manifest = store.read_manifest(cache)
    manifest["source"].update(store._stat_fingerprint(str(source)))
    store._write_manifest(cache, manifest)

    os.unlink(os.path.join(cache, "depth_m.npy"))
    assert store.cache_is_current(cache, str(source)) is False


def test_verify_or_rebuild_accepts_an_unchanged_source_with_new_mtime(tmp_path) -> None:
    cache = build_cache(str(tmp_path / "cache"))
    source = tmp_path / "source.dlis"
    source.write_bytes(b"payload")
    import hashlib

    digest = hashlib.sha256(b"payload").hexdigest()
    manifest = store.read_manifest(cache)
    manifest["source"].update(store._stat_fingerprint(str(source)))
    manifest["source"]["sha256"] = digest
    store._write_manifest(cache, manifest)

    assert store._verify_or_rebuild(cache, str(source)) is True
    refreshed = store.read_manifest(cache)
    assert refreshed["source"]["sha256"] == digest


def test_verify_or_rebuild_rejects_changed_content(tmp_path) -> None:
    cache = build_cache(str(tmp_path / "cache"))
    source = tmp_path / "source.dlis"
    source.write_bytes(b"payload")
    manifest = store.read_manifest(cache)
    manifest["source"].update(store._stat_fingerprint(str(source)))
    manifest["source"]["sha256"] = "f" * 64
    store._write_manifest(cache, manifest)

    assert store._verify_or_rebuild(cache, str(source)) is False


def test_ensure_cache_rejects_a_missing_source(tmp_path) -> None:
    with pytest.raises(store.AcousticStoreError, match="not found"):
        store.ensure_cache(str(tmp_path / "nope.dlis"), str(tmp_path / "cache"))


def _current_fixture_cache(tmp_path) -> tuple[str, str]:
    cache = build_cache(str(tmp_path / "cache"))
    source = tmp_path / "source.dlis"
    source.write_bytes(b"payload")
    manifest = store.read_manifest(cache)
    manifest["source"].update(store._stat_fingerprint(str(source)))
    store._write_manifest(cache, manifest)
    return cache, str(source)


def test_ensure_cache_reuses_a_matching_extraction(monkeypatch, tmp_path) -> None:
    cache, source = _current_fixture_cache(tmp_path)
    monkeypatch.setattr(
        store, "_extract", lambda *args, **kwargs: pytest.fail("cache should be reused")
    )
    manifest = store.ensure_cache(source, cache)
    assert manifest["frame"] == "60B"
    assert manifest["waveform_channel"] == "WFA3_MONO"


def test_ensure_cache_reextracts_when_the_channel_changes(monkeypatch, tmp_path) -> None:
    cache, source = _current_fixture_cache(tmp_path)
    calls: dict = {}

    def fake_extract(*args, **kwargs):
        calls.update(kwargs)
        return {"rebuilt": True}

    monkeypatch.setattr(store, "_extract", fake_extract)
    assert store.ensure_cache(source, cache, waveform_channel="WFA1_MONO") == {"rebuilt": True}
    assert calls["waveform_channel"] == "WFA1_MONO"


def test_manifest_request_check_covers_geometry_parameters(tmp_path) -> None:
    manifest = store.read_manifest(build_cache(str(tmp_path / "cache")))
    request = {
        "frame": "60B",
        "waveform_channel": "WFA3_MONO",
        "depth_channel": None,
        "dt_us": 10.0,
        "ref_receiver": 6,
    }
    assert store._manifest_matches_request(manifest, **request) is True
    assert store._manifest_matches_request(manifest, **{**request, "dt_us": 20.0}) is False
    assert store._manifest_matches_request(manifest, **{**request, "ref_receiver": 5}) is False
    assert store._manifest_matches_request(manifest, **{**request, "frame": "40B"}) is False


def test_inspect_dlis_rejects_a_missing_file(tmp_path) -> None:
    with pytest.raises(store.AcousticStoreError, match="not found"):
        store.inspect_dlis(str(tmp_path / "nope.dlis"))


def test_depth_scale_documents_the_unit_it_could_not_parse() -> None:
    _, text = store.depth_factors_from_units("stones")
    assert text == "stones"


# --------------------------------------------------------------------------
# Loading
# --------------------------------------------------------------------------


def test_load_cache_exposes_geometry(tmp_path) -> None:
    cache = store.load_cache(build_cache(str(tmp_path / "cache")))
    fixture = synthetic_fixture()

    assert cache.n_levels == fixture["raw"].shape[0]
    assert cache.n_receivers == 13
    assert cache.n_samples == 512
    assert cache.dt_us == 10.0
    assert cache.ref_receiver == 6
    assert np.array_equal(cache.sp_m, np.asarray(SONICSCANNER_SP_M))
    assert cache.depth_range == (float(fixture["depth_m"][0]), float(fixture["depth_m"][-1]))
    geometry = cache.geometry()
    assert geometry.n_samples == 512
    assert np.array_equal(geometry.sp_m, np.asarray(SONICSCANNER_SP_M))


def test_load_cache_is_memory_mapped(tmp_path) -> None:
    cache = store.load_cache(build_cache(str(tmp_path / "cache")))
    assert isinstance(cache.waveforms, np.memmap)
    assert cache.waveforms.flags.writeable is False


def test_gather_and_slab_return_raw_counts(tmp_path) -> None:
    cache = store.load_cache(build_cache(str(tmp_path / "cache")))
    fixture = synthetic_fixture()
    assert np.array_equal(cache.gather(2), fixture["raw"][2])
    slab = cache.slab(1, 4)
    assert slab.shape == (3, 13, 512)
    assert np.array_equal(slab, fixture["raw"][1:4])
    assert isinstance(slab, np.ndarray) and not isinstance(slab, np.memmap)


def test_vendor_curves_load_with_nan_preserved(tmp_path) -> None:
    cache = store.load_cache(build_cache(str(tmp_path / "cache")))
    assert set(cache.vendor) == {"dtco"}
    vendor = np.asarray(cache.vendor["dtco"])
    assert vendor.dtype == np.float32
    assert np.isnan(vendor[cache.n_levels // 2])


def test_vendor_curves_are_optional(tmp_path) -> None:
    cache = store.load_cache(build_cache(str(tmp_path / "cache"), with_vendor=False))
    assert cache.vendor == {}


def test_depth_indices_inclusive_window(tmp_path) -> None:
    cache = store.load_cache(build_cache(str(tmp_path / "cache")))
    depth = np.asarray(cache.depth_m)
    lo, hi = cache.depth_indices(float(depth[2]), float(depth[5]))
    assert (lo, hi) == (2, 6)


def test_depth_indices_open_ended(tmp_path) -> None:
    cache = store.load_cache(build_cache(str(tmp_path / "cache")))
    assert cache.depth_indices(None, None) == (0, cache.n_levels)
    assert cache.depth_indices(None, -1e9) == (0, 0)
    assert cache.depth_indices(1e9, None) == (cache.n_levels, cache.n_levels)


def test_load_cache_reports_a_missing_manifest(tmp_path) -> None:
    with pytest.raises(store.AcousticStoreError, match="No acoustic cache"):
        store.load_cache(str(tmp_path / "empty"))


def test_load_cache_reports_missing_arrays(tmp_path) -> None:
    cache = build_cache(str(tmp_path / "cache"))
    os.unlink(os.path.join(cache, "waveforms.npy"))
    with pytest.raises(store.AcousticStoreError, match="incomplete"):
        store.load_cache(cache)


def test_load_cache_rejects_a_shape_mismatch(tmp_path) -> None:
    cache = build_cache(str(tmp_path / "cache"))
    np.save(os.path.join(cache, "depth_m.npy"), np.zeros(3))
    with pytest.raises(store.AcousticStoreError, match="inconsistent"):
        store.load_cache(cache)


def test_clear_cache_removes_arrays_and_manifest(tmp_path) -> None:
    cache = build_cache(str(tmp_path / "cache"))
    store.clear_cache(cache)
    assert os.listdir(cache) == []


# --------------------------------------------------------------------------
# Extraction semantics (pure helpers)
# --------------------------------------------------------------------------


def test_squeeze_waveform_drops_dlis_singletons() -> None:
    raw = np.zeros((4, 1, 13, 512), dtype=np.int16)
    assert store._squeeze_waveform(raw).shape == (4, 13, 512)


def test_squeeze_waveform_keeps_a_plain_three_dim_channel() -> None:
    raw = np.zeros((4, 13, 512), dtype=np.int16)
    assert store._squeeze_waveform(raw).shape == (4, 13, 512)


def test_squeeze_waveform_rejects_scalars() -> None:
    with pytest.raises(store.AcousticStoreError, match="expected"):
        store._squeeze_waveform(np.zeros((4, 1), dtype=np.int16))


def test_mask_vendor_marks_null_and_nonpositive_as_nan() -> None:
    values = np.array([140.0, -999.25, 0.0, 0.5, np.nan], dtype=np.float64)
    masked = store._mask_vendor(values, values.size)
    assert np.isnan(masked[1]) and np.isnan(masked[2]) and np.isnan(masked[4])
    assert masked[0] == pytest.approx(140.0)
    assert masked[3] == pytest.approx(0.5)
    assert masked.dtype == np.float32


# --------------------------------------------------------------------------
# Acoustic capability
# --------------------------------------------------------------------------


def _channel(name: str, dims: list[int]) -> dict:
    return {
        "name": name,
        "dimension": dims,
        "loadable": store._is_waveform_shape(dims),
    }


def _inspection(tools: list[dict] | None = None, channels: list[dict] | None = None) -> dict:
    return {
        "tools": tools or [],
        "suggested_frame": "60B",
        "frames": [{"name": "60B", "waveform_channels": channels or []}],
    }


def _tool(name: str, description: str = "") -> dict:
    return {
        "name": name,
        "description": description,
        "trademark_name": f"{name}-B",
        "generic_name": name,
    }


def test_capability_reads_the_sonicscanner_tool_block() -> None:
    capability = store.acoustic_capability(
        _inspection(
            [ _tool("MAXS", "Multimode Array Sonic Xmitter Sonde") ],
            [_channel("WFA3_MONO", [1, 13, 512])],
        )
    )
    assert capability["supported"] is True
    assert capability["family"] == "SonicScanner"
    assert capability["tool"]["name"] == "MAXS"
    assert capability["channel"] == "WFA3_MONO"
    assert capability["geometry"] == {
        "n_receivers": 13, "n_samples": 512, "leading_dims": [],
    }


def test_capability_falls_back_to_channel_geometry_without_tool_metadata() -> None:
    capability = store.acoustic_capability(
        _inspection([], [_channel("WFA3_MONO", [1, 13, 512])])
    )
    assert capability["supported"] is True
    assert capability["family"] is None


def test_capability_rejects_a_dipole_only_file() -> None:
    capability = store.acoustic_capability(
        _inspection([], [_channel("WFA5_DIIN", [1, 13, 763])])
    )
    assert capability["supported"] is False
    assert "dipole" in capability["reason"].lower()
    assert "WFA3_MONO" in capability["reason"]


def test_capability_accepts_other_recording_lengths() -> None:
    """Monopole P&S Standard records 13 x 1000 @ 20 µs; geometry not sample count gates."""
    capability = store.acoustic_capability(
        _inspection([], [_channel("WFA3_MONO", [1, 13, 1000])])
    )
    assert capability["supported"] is True
    assert capability["geometry"] == {
        "n_receivers": 13, "n_samples": 1000, "leading_dims": [],
    }


def test_capability_rejects_a_deck_without_thirteen_receivers() -> None:
    capability = store.acoustic_capability(
        _inspection([], [_channel("WFA1_MONO", [1, 8, 256])])
    )
    assert capability["supported"] is False
    assert "13 receivers" in capability["reason"]


def test_capability_rejects_a_too_short_trace() -> None:
    capability = store.acoustic_capability(
        _inspection([], [_channel("WFA3_MONO", [1, 13, 8])])
    )
    assert capability["supported"] is False
    assert "at least 16 samples" in capability["reason"]


def test_capability_flags_a_declared_step_that_differs_from_the_default() -> None:
    """A 20 µs Monopole P&S Standard capture must not silently run at 10 µs."""
    channel = _channel("WFA3_MONO", [1, 13, 1000])
    channel["waveform_step_us"] = 20.0
    capability = store.acoustic_capability(_inspection([], [channel]))
    assert capability["supported"] is True
    assert "20" in capability["dt_note"]
    assert "sampleIntervalUs" in capability["dt_note"]


def test_capability_is_quiet_when_the_declared_step_matches() -> None:
    channel = _channel("WFA3_MONO", [1, 13, 512])
    channel["waveform_step_us"] = 10.0
    capability = store.acoustic_capability(_inspection([], [channel]))
    assert capability["supported"] is True
    assert capability.get("dt_note") is None


def test_capability_rejects_a_multi_component_array() -> None:
    capability = store.acoustic_capability(
        _inspection([], [_channel("WFA3", [1, 4, 13, 512])])
    )
    assert capability["supported"] is False


def test_capability_rejects_another_acoustic_tool_family() -> None:
    capability = store.acoustic_capability(
        _inspection(
            [_tool("XMAC", "Cross-multipole Array Acoustilog")],
            [_channel("WFA3_MONO", [1, 13, 512])],
        )
    )
    assert capability["supported"] is False
    assert "XMAC" in capability["reason"]


def test_capability_reports_an_unknown_requested_channel() -> None:
    capability = store.acoustic_capability(
        _inspection([], [_channel("WFA3_MONO", [1, 13, 512])]),
        channel="WFA9_MONO",
    )
    assert capability["supported"] is False
    assert "WFA9_MONO" in capability["reason"]
    assert "WFA3_MONO" in capability["reason"]


def test_capability_reports_a_frame_without_waveforms() -> None:
    capability = store.acoustic_capability(_inspection([], []))
    assert capability["supported"] is False
    assert "no waveform arrays" in capability["reason"]


# --------------------------------------------------------------------------
# Optional real-file integration
# --------------------------------------------------------------------------

_REAL_DLIS = os.environ.get("CLASTOS_ACOUSTIC_DLIS")

requires_real_dlis = pytest.mark.skipif(
    not _REAL_DLIS or not os.path.isfile(_REAL_DLIS),
    reason="set CLASTOS_ACOUSTIC_DLIS to a SonicScanner DLIS to run extraction tests",
)


@requires_real_dlis
def test_inspect_real_dlis_reports_waveform_geometry() -> None:
    info = store.inspect_dlis(_REAL_DLIS)
    assert info["file_type"] == "dlis"
    assert info["suggested_geometry"]["n_receivers"] >= 4
    assert info["suggested_geometry"]["n_samples"] >= 64
    names = [
        channel["name"]
        for frame in info["frames"]
        for channel in frame["waveform_channels"]
    ]
    assert names


@requires_real_dlis
def test_extract_real_dlis_then_reopen_from_cache(tmp_path) -> None:
    cache_dir = str(tmp_path / "cache")
    manifest = store.ensure_cache(
        _REAL_DLIS, cache_dir, source_sha256="0" * 64
    )
    assert manifest["n_levels"] > 0
    assert manifest["depth_max_m"] > manifest["depth_min_m"]

    cache = store.load_cache(cache_dir)
    assert cache.waveforms.shape == (
        manifest["n_levels"],
        manifest["n_receivers"],
        manifest["n_samples"],
    )
    assert store.cache_is_current(cache_dir, _REAL_DLIS)
