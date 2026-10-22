"""Golden-fixture gate for the acoustic STC port.

The fixtures were produced by the **original** standalone pipeline
(``scripts/make_acoustic_fixtures.py`` executes
``build_main_stc_RT_fast.py``'s own functions). This test replays them through
the ClastOS port and demands ``np.array_equal``.

Two fixtures:

- ``synthetic_small.npz`` — 8 deterministic depths, every map stored.
- ``c0009a_slice_64.npz`` — 64 recorded C0009A depths. Full maps for four
  depths; the reduced ``(profile, tau)`` products for all 64, which is what the
  pipeline actually consumes downstream.

Transmitter mode is checked on depths 3..60 of the real slice: the ±3 shot
window must stay inside the slice, and outside it the fixture simply does not
carry the neighbouring gathers.
"""
from __future__ import annotations

import os

import numpy as np
import pytest

from petrophysics.acoustic import (
    SONICSCANNER_SP_M,
    AcousticGeometry,
    STCEngine,
    STCParams,
    receiver_map,
    reduce_map,
    transmitter_stack,
)

FIXTURES = os.path.join(os.path.dirname(__file__), "fixtures", "acoustic")
SYNTHETIC = os.path.join(FIXTURES, "synthetic_small.npz")
REAL_SLICE = os.path.join(FIXTURES, "c0009a_slice_64.npz")

GATE_ORDER = (
    "coh_thr", "mud_dt", "t0_min", "t0_max",
    "p_lo", "p_hi", "s_lo", "s_hi",
    "s_w", "vr_lo", "vr_hi",
)


def _engine() -> STCEngine:
    return STCEngine(AcousticGeometry(sp_m=SONICSCANNER_SP_M.copy()), STCParams())


@pytest.fixture(scope="module")
def engine() -> STCEngine:
    return _engine()


def _load(path: str) -> dict:
    if not os.path.isfile(path):
        pytest.skip(
            f"missing fixture {os.path.basename(path)} — regenerate with "
            f"scripts/make_acoustic_fixtures.py"
        )
    with np.load(path) as data:
        return {key: data[key] for key in data.files}


def _centered_map(engine: STCEngine, frame: np.ndarray) -> np.ndarray:
    start, rel = engine.centered_subarray()
    return engine.stc_map(frame, start, int(engine.params.nrsa), rel)


def _assert_equal(actual, expected, label: str) -> None:
    assert np.array_equal(actual, expected, equal_nan=True), (
        f"{label}: values differ (max abs diff "
        f"{np.nanmax(np.abs(np.asarray(actual, float) - np.asarray(expected, float))):.3e})"
    )


# --------------------------------------------------------------------------
# Parameter drift guard
# --------------------------------------------------------------------------


@pytest.mark.parametrize("path", [SYNTHETIC, REAL_SLICE])
def test_default_parameters_match_the_reference_run(engine: STCEngine, path: str) -> None:
    fixture = _load(path)
    params = engine.params
    actual = np.array([getattr(params, name) for name in GATE_ORDER])
    _assert_equal(actual, fixture["gates"], "gates")
    _assert_equal(engine.slowness.astype(np.float32), fixture["slowness"], "slowness grid")
    _assert_equal(engine.times.astype(np.float32), fixture["times"], "time grid")


@pytest.mark.parametrize("path", [SYNTHETIC, REAL_SLICE])
def test_inband_mask_matches_the_reference(engine: STCEngine, path: str) -> None:
    _assert_equal(engine.inband, _load(path)["inband"].astype(bool), "inband")


# --------------------------------------------------------------------------
# Synthetic fixture — all depths, all maps
# --------------------------------------------------------------------------


def test_synthetic_maps_are_bit_identical(engine: STCEngine) -> None:
    fixture = _load(SYNTHETIC)
    raw = fixture["raw"]
    maps_r = fixture["map_R"]
    maps_t = fixture["map_T"]
    n = raw.shape[0]

    frames = [engine.filter_gather(raw[i]) for i in range(n)]
    anchors = [engine.anchor(frame) for frame in frames]
    shot_maps = {i: _centered_map(engine, frames[i]) for i in range(n)}

    for i in range(n):
        _assert_equal(engine.anchor(frames[i]), fixture["anchor"][i], f"anchor {i}")
        _assert_equal(receiver_map(engine, frames[i]), maps_r[i], f"R map {i}")
        stacked = transmitter_stack(engine, shot_maps, anchors, i, n)
        assert stacked is not None, f"T map {i} unexpectedly missing"
        _assert_equal(stacked, maps_t[i], f"T map {i}")


def test_synthetic_products_and_picks_are_bit_identical(engine: STCEngine) -> None:
    fixture = _load(SYNTHETIC)
    raw = fixture["raw"]
    frames = [engine.filter_gather(raw[i]) for i in range(raw.shape[0])]
    anchors = [engine.anchor(frame) for frame in frames]
    shot_maps = {i: _centered_map(engine, frames[i]) for i in range(raw.shape[0])}

    r_profiles, r_taus = [], []
    t_profiles, t_taus = [], []
    for i in range(raw.shape[0]):
        profile, tau = reduce_map(receiver_map(engine, frames[i]), engine.inband)
        r_profiles.append(profile)
        r_taus.append(tau)
        stacked = transmitter_stack(engine, shot_maps, anchors, i, raw.shape[0])
        if stacked is None:
            t_profiles.append(np.full(engine.n_slowness, np.nan, dtype=np.float32))
            t_taus.append(np.zeros(engine.n_slowness, dtype=np.int16))
        else:
            profile, tau = reduce_map(stacked, engine.inband)
            t_profiles.append(profile)
            t_taus.append(tau)

    _assert_equal(np.stack(r_profiles), fixture["R_profile"], "R profile")
    _assert_equal(np.stack(r_taus), fixture["R_tau"], "R tau")
    _assert_equal(np.stack(t_profiles), fixture["T_profile"], "T profile")
    _assert_equal(np.stack(t_taus), fixture["T_tau"], "T tau")


# --------------------------------------------------------------------------
# Real C0009A slice
# --------------------------------------------------------------------------


def test_real_slice_receiver_mode_is_bit_identical(engine: STCEngine) -> None:
    fixture = _load(REAL_SLICE)
    raw = fixture["raw"]
    stored_profiles = fixture["R_profile"]
    stored_taus = fixture["R_tau"]

    for i in range(raw.shape[0]):
        frame = engine.filter_gather(raw[i])
        _assert_equal(engine.anchor(frame), fixture["anchor"][i], f"anchor {i}")
        profile, tau = reduce_map(receiver_map(engine, frame), engine.inband)
        _assert_equal(profile, stored_profiles[i], f"R profile {i}")
        _assert_equal(tau, stored_taus[i], f"R tau {i}")


@pytest.mark.parametrize("slot", [0, 1, 2, 3])
def test_real_slice_stored_maps_are_bit_identical(engine: STCEngine, slot: int) -> None:
    fixture = _load(REAL_SLICE)
    index = int(fixture["map_index"][slot])
    frame = engine.filter_gather(fixture["raw"][index])
    _assert_equal(receiver_map(engine, frame), fixture["map_R"][slot], f"R map {slot}")


def test_real_slice_transmitter_mode_is_bit_identical(engine: STCEngine) -> None:
    fixture = _load(REAL_SLICE)
    raw = fixture["raw"]
    n = raw.shape[0]
    frames = [engine.filter_gather(raw[i]) for i in range(n)]
    anchors = [engine.anchor(frame) for frame in frames]
    shot_maps = {i: _centered_map(engine, frames[i]) for i in range(n)}

    checked = 0
    for i in range(3, n - 3):
        stacked = transmitter_stack(engine, shot_maps, anchors, i, n)
        assert stacked is not None, f"T map {i} unexpectedly missing"
        profile, tau = reduce_map(stacked, engine.inband)
        _assert_equal(profile, fixture["T_profile"][i], f"T profile {i}")
        _assert_equal(tau, fixture["T_tau"][i], f"T tau {i}")
        checked += 1
    assert checked == n - 6


def test_real_slice_stored_transmitter_maps_are_bit_identical(engine: STCEngine) -> None:
    fixture = _load(REAL_SLICE)
    raw = fixture["raw"]
    n = raw.shape[0]
    frames = [engine.filter_gather(raw[i]) for i in range(n)]
    anchors = [engine.anchor(frame) for frame in frames]
    shot_maps = {i: _centered_map(engine, frames[i]) for i in range(n)}
    for slot, index in enumerate(fixture["map_index"]):
        stacked = transmitter_stack(engine, shot_maps, anchors, int(index), n)
        assert stacked is not None
        _assert_equal(stacked, fixture["map_T"][slot], f"T map slot {slot}")


def test_real_slice_products_match_stored_reduction(engine: STCEngine) -> None:
    """The reduced products are exactly what the reference stored, not a re-derivation."""
    fixture = _load(REAL_SLICE)
    for slot, index in enumerate(fixture["map_index"]):
        profile, tau = reduce_map(fixture["map_R"][slot], fixture["inband"].astype(bool))
        _assert_equal(profile, fixture["R_profile"][int(index)], f"R profile {index}")
        _assert_equal(tau, fixture["R_tau"][int(index)], f"R tau {index}")


# --------------------------------------------------------------------------
# Picks
# --------------------------------------------------------------------------


@pytest.mark.parametrize("path", [SYNTHETIC, REAL_SLICE])
def test_track_reproduces_the_reference_pick_log(engine: STCEngine, path: str) -> None:
    from petrophysics.acoustic import track

    fixture = _load(path)

    logs_r, _stats_rp, _stats_rs = track(
        fixture["R_profile"], fixture["R_tau"], engine
    )
    logs_t, _stats_tp, _stats_ts = track(
        fixture["T_profile"], fixture["T_tau"], engine
    )

    keys = {
        "P": "P", "S": "S", "dP": "P_despiked", "dS": "S_despiked",
        "CP": "P_coh", "CS": "S_coh",
    }
    for fixture_key, log_key in keys.items():
        _assert_equal(logs_r[log_key], fixture[f"picks_R_{fixture_key}"], f"R {fixture_key}")
        _assert_equal(logs_t[log_key], fixture[f"picks_T_{fixture_key}"], f"T {fixture_key}")


@pytest.mark.parametrize("path", [SYNTHETIC, REAL_SLICE])
def test_track_gap_counts_match_the_reference(engine: STCEngine, path: str) -> None:
    from petrophysics.acoustic import track
    from petrophysics.acoustic.picks import GAP_KEYS

    fixture = _load(path)
    _, stats_rp, stats_rs = track(fixture["R_profile"], fixture["R_tau"], engine)
    _, stats_tp, stats_ts = track(fixture["T_profile"], fixture["T_tau"], engine)

    for label, stats in (
        ("R_P", stats_rp), ("R_S", stats_rs), ("T_P", stats_tp), ("T_S", stats_ts),
    ):
        expected = fixture[f"stats_{label}"]
        actual = np.array([stats[key] for key in GAP_KEYS], dtype=expected.dtype)
        _assert_equal(actual, expected, f"stats {label}")
