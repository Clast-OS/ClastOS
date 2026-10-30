"""Bit-identity gate for the acoustic STC kernel.

The ported kernel must reproduce the validated standalone pipeline exactly, not
approximately. The reference implementation below is a verbatim transcription of
``stc_sub_ref`` / ``shift_trace`` from
``PINN/Acoustic_Processing/_bench_stc4.py`` (itself copied from
``build_main_stc_RT.py``), so this file is the contract: if the two disagree by
one ULP, the port is wrong.

``np.array_equal`` is used deliberately. ``assert_allclose`` would hide exactly
the class of bug this test exists to catch — an accumulation-order change.
"""
from __future__ import annotations

import numpy as np
import pytest

from petrophysics.acoustic import (
    SONICSCANNER_SP_M,
    AcousticGeometry,
    STCEngine,
    STCParams,
    anchor_r7,
    filt,
    fir,
    receiver_map,
    reduce_map,
    sheared_start,
    transmitter_stack,
    transmitter_synthetic_stack,
    usable_shots,
)

# --------------------------------------------------------------------------
# Reference implementation (verbatim from the standalone pipeline)
# --------------------------------------------------------------------------


def ref_shift_trace(r: np.ndarray, h: float, n: int) -> np.ndarray:
    out = np.zeros(n)
    i0, f = int(np.floor(h)), h - np.floor(h)
    if i0 < 0 or i0 >= n - 1:
        return out
    if f == 0:
        out[: n - i0] = r[i0:n]
    else:
        n1 = n - i0 - 1
        out[:n1] = r[i0: i0 + n1] * (1 - f) + r[i0 + 1: i0 + 1 + n1] * f
    return out


def ref_stc_map(
    g: np.ndarray,
    start: int,
    m0: int,
    rel: np.ndarray,
    slows: np.ndarray,
    times: np.ndarray,
    win: int,
    seg: int,
    dt_us: float,
) -> np.ndarray:
    out = np.zeros((len(slows), len(times)))
    for si, s in enumerate(slows):
        gg = np.stack(
            [ref_shift_trace(g[start + a], s * rel[a] / dt_us, seg) for a in range(m0)]
        )
        st = gg.sum(axis=0)
        es = np.cumsum(np.r_[0.0, st * st])
        ea = np.cumsum(np.r_[0.0, (gg * gg).sum(axis=0)])
        for ti, t in enumerate(times):
            i0 = int(round(t / dt_us))
            i1 = min(seg, i0 + win)
            if i1 - i0 < 4:
                continue
            out[si, ti] = (es[i1] - es[i0]) / (m0 * (ea[i1] - ea[i0]) + 1e-12)
    return np.clip(out, 0, 1)


# --------------------------------------------------------------------------
# Fixtures
# --------------------------------------------------------------------------


def synthetic_gather(
    n_depth: int = 6,
    n_rx: int = 13,
    n_samples: int = 512,
    dt_us: float = 10.0,
    seed: int = 11,
) -> np.ndarray:
    """A deterministic band-limited gather with moveout, plus low-level noise.

    Values are int16-like in magnitude (the real store is raw counts) so the
    filter and the 1e-12 energy epsilon are exercised at realistic scale.
    """
    rng = np.random.default_rng(seed)
    t = np.arange(n_samples) * dt_us
    out = np.zeros((n_depth, n_rx, n_samples), dtype=np.float64)
    for d in range(n_depth):
        slow = 120.0 + 3.0 * d  # us/ft, drifts with depth
        for a in range(n_rx):
            t0 = 900.0 + slow * a * 0.5
            x = (t - t0) / 40.0
            wavelet = (1.0 - 2.0 * np.pi**2 * x**2) * np.exp(-np.pi**2 * x**2)
            out[d, a] = 3000.0 * wavelet + rng.normal(0.0, 4.0, n_samples)
    return out


@pytest.fixture(scope="module")
def engine() -> STCEngine:
    geometry = AcousticGeometry(sp_m=SONICSCANNER_SP_M.copy())
    return STCEngine(geometry, STCParams())


@pytest.fixture(scope="module")
def filtered(engine: STCEngine) -> np.ndarray:
    raw = synthetic_gather()
    return np.stack([engine.filter_gather(raw[d]) for d in range(raw.shape[0])])


# --------------------------------------------------------------------------
# DSP primitives
# --------------------------------------------------------------------------


def test_fir_matches_reference_definition(engine: STCEngine) -> None:
    taps = 69
    n = np.arange(taps)
    k = n - (taps - 1) // 2

    def sn2(x):
        return np.where(np.abs(x) < 1e-12, 1.0, np.sin(np.pi * x) / (np.pi * x))

    fl, fh = 3000.0 / 100_000.0, 16101.5 / 100_000.0
    h = 2 * fh * sn2(2 * fh * k) - 2 * fl * sn2(2 * fl * k)
    expected = h * (0.54 - 0.46 * np.cos(2 * np.pi * n / (taps - 1)))
    assert np.array_equal(engine.hfir, fir(3000.0, 16101.5, taps, 100_000.0))
    assert np.array_equal(engine.hfir, expected)


def test_fir_rounds_even_tap_count() -> None:
    assert fir(3000.0, 16000.0, 70, 100_000.0).size == 71


def test_filter_is_bandpass_then_demean(engine: STCEngine, filtered: np.ndarray) -> None:
    # Every filtered trace must be zero-mean by construction.
    assert np.allclose(filtered.mean(axis=2), 0.0, atol=1e-10)


def test_anchor_uses_reference_receiver(engine: STCEngine, filtered: np.ndarray) -> None:
    anchor = engine.anchor(filtered[0])
    assert np.isfinite(anchor)
    assert 0.0 <= anchor <= engine.geometry.n_samples * engine.geometry.dt_us


def test_anchor_silent_trace_is_nan(engine: STCEngine) -> None:
    silent = np.zeros((engine.geometry.n_receivers, engine.seg))
    assert np.isnan(anchor_r7(silent, engine.geometry.ref_receiver, engine.geometry.dt_us))


# --------------------------------------------------------------------------
# STC kernel bit-identity
# --------------------------------------------------------------------------


@pytest.mark.parametrize("start", [0, 3, 6])
def test_receiver_subarray_map_is_bit_identical(
    engine: STCEngine, filtered: np.ndarray, start: int
) -> None:
    m0 = engine.params.nrsa
    rel = engine.relative_offsets(start, m0)
    expected = ref_stc_map(
        filtered[0],
        start,
        m0,
        rel,
        engine.slowness,
        engine.times,
        engine.win,
        engine.seg,
        engine.geometry.dt_us,
    )
    actual = engine.stc_map(filtered[0], start, m0, rel)
    assert np.array_equal(actual, expected), (
        f"max abs diff {np.abs(actual - expected).max():.3e} at subarray {start}"
    )


def test_centered_subarray_map_is_bit_identical(
    engine: STCEngine, filtered: np.ndarray
) -> None:
    start, rel = engine.centered_subarray()
    m0 = engine.params.nrsa
    expected = ref_stc_map(
        filtered[2],
        start,
        m0,
        rel,
        engine.slowness,
        engine.times,
        engine.win,
        engine.seg,
        engine.geometry.dt_us,
    )
    actual = engine.stc_map(filtered[2], start, m0, rel)
    assert np.array_equal(actual, expected)


def test_receiver_mode_mean_is_bit_identical(
    engine: STCEngine, filtered: np.ndarray
) -> None:
    nrsa = engine.params.nrsa
    n_sub = engine.geometry.n_receivers - nrsa + 1
    per_subarray = [
        ref_stc_map(
            filtered[1],
            s0,
            nrsa,
            engine.relative_offsets(s0, nrsa),
            engine.slowness,
            engine.times,
            engine.win,
            engine.seg,
            engine.geometry.dt_us,
        )
        for s0 in range(n_sub)
    ]
    expected = np.mean(per_subarray, axis=0).astype(np.float32)
    actual = receiver_map(engine, filtered[1])
    assert np.array_equal(actual, expected)


def test_map_is_bounded_and_shaped(engine: STCEngine, filtered: np.ndarray) -> None:
    start, rel = engine.centered_subarray()
    coh = engine.stc_map(filtered[0], start, engine.params.nrsa, rel)
    assert coh.shape == (engine.n_slowness, engine.n_times)
    assert coh.min() >= 0.0 and coh.max() <= 1.0


def test_plan_cache_reuses_identical_geometry(engine: STCEngine) -> None:
    rel_a = engine.relative_offsets(0, engine.params.nrsa)
    rel_b = engine.relative_offsets(0, engine.params.nrsa)
    first = engine.plan(rel_a, engine.params.nrsa)
    second = engine.plan(rel_b, engine.params.nrsa)
    assert first is second


def test_plan_cache_separates_different_geometry(engine: STCEngine) -> None:
    nrsa = engine.params.nrsa
    first = engine.plan(engine.relative_offsets(0, nrsa), nrsa)
    second = engine.plan(engine.relative_offsets(3, nrsa), nrsa)
    assert first is not second


# --------------------------------------------------------------------------
# Map reduction (the memory decision)
# --------------------------------------------------------------------------


def test_reduce_map_equals_full_cube_products(engine: STCEngine, filtered: np.ndarray) -> None:
    start, rel = engine.centered_subarray()
    coh = engine.stc_map(filtered[0], start, engine.params.nrsa, rel)
    profile, tau_index = reduce_map(coh, engine.inband)

    assert np.array_equal(profile, coh[:, engine.inband].max(axis=1))
    assert np.array_equal(tau_index.astype(np.int64), coh.argmax(axis=1))


def test_tau_index_dtype_is_compact(engine: STCEngine, filtered: np.ndarray) -> None:
    start, rel = engine.centered_subarray()
    coh = engine.stc_map(filtered[0], start, engine.params.nrsa, rel)
    _, tau_index = reduce_map(coh, engine.inband)
    assert tau_index.dtype == np.int16


# --------------------------------------------------------------------------
# Transmitter-mode stacking
# --------------------------------------------------------------------------


def test_transmitter_stack_averages_aligned_shots(engine: STCEngine) -> None:
    shape = (engine.n_slowness, engine.n_times)
    maps = {j: np.full(shape, 0.4 + 0.01 * j, dtype=np.float32) for j in range(6)}
    anchors = {j: 1000.0 for j in range(6)}
    stacked = transmitter_stack(engine, maps, anchors, depth_index=3, n_depth=10)
    assert stacked is not None
    assert np.allclose(stacked, np.mean([m for m in maps.values()], axis=0), atol=1e-6)


def test_transmitter_stack_keeps_all_measurable_shots_when_anchors_vary(engine: STCEngine) -> None:
    stack_engine = STCEngine(engine.geometry, STCParams(nshots=11))
    shape = (stack_engine.n_slowness, stack_engine.n_times)
    # Anchor spread changes the alignment shifts, not the selected stack count.
    maps = {j: np.full(shape, 0.5, dtype=np.float32) for j in range(15)}
    anchors = {j: (1000.0 if j % 2 == 0 else 9000.0) for j in range(15)}
    kept, detail = usable_shots(stack_engine, anchors, depth_index=7, n_depth=15)
    assert kept == detail["window"]
    assert len(kept) == 11
    stacked = transmitter_stack(stack_engine, maps, anchors, depth_index=7, n_depth=15)
    assert stacked is not None


def test_transmitter_stack_computes_from_partial_window(engine: STCEngine) -> None:
    """Stacking is an SNR aid: fewer than four shots must still compute."""
    shape = (engine.n_slowness, engine.n_times)
    maps = {j: np.full(shape, 0.5, dtype=np.float32) for j in range(3)}
    anchors = {j: 1000.0 for j in range(3)}
    stacked = transmitter_stack(engine, maps, anchors, depth_index=1, n_depth=3)
    assert stacked is not None
    assert np.allclose(stacked, 0.5, atol=1e-6)


def test_transmitter_stack_computes_from_single_shot() -> None:
    """nshots=1 (stacking option off) is a plain centered-subarray map."""
    engine = STCEngine(AcousticGeometry(sp_m=SONICSCANNER_SP_M.copy()), STCParams(nshots=1))
    shape = (engine.n_slowness, engine.n_times)
    maps = {j: np.full(shape, 0.25 + 0.05 * j, dtype=np.float32) for j in range(6)}
    anchors = {j: 1000.0 for j in range(6)}
    stacked = transmitter_stack(engine, maps, anchors, depth_index=3, n_depth=6)
    assert stacked is not None
    assert np.allclose(stacked, maps[3], atol=1e-6)


def test_transmitter_stack_ignores_missing_shot_maps(engine: STCEngine) -> None:
    shape = (engine.n_slowness, engine.n_times)
    maps = {j: np.full(shape, 0.5, dtype=np.float32) for j in range(6)}
    anchors = {j: 1000.0 for j in range(6)}
    del maps[2]  # one shot's map never got computed
    stacked = transmitter_stack(engine, maps, anchors, depth_index=3, n_depth=10)
    assert stacked is not None


def test_sheared_start_walks_one_column_per_firing(engine: STCEngine) -> None:
    """FIG-55: the NRSA window shifts one receiver column per firing turn."""
    n_rx = engine.geometry.n_receivers
    assert [sheared_start(n_rx, 7, o) for o in range(-3, 4)] == list(range(7))
    assert sheared_start(n_rx, 7, 0) == 3  # the centered subarray for 13 receivers


def test_sheared_start_clamps_inside_the_array(engine: STCEngine) -> None:
    """NRSA + levels wider than the array clamp instead of going out of bounds."""
    n_rx = engine.geometry.n_receivers
    assert sheared_start(n_rx, 9, -3) == 0
    assert sheared_start(n_rx, 9, 3) == n_rx - 9
    assert 0 <= sheared_start(n_rx, 12, 0) <= n_rx - 12


# Transmitter synthetic stack — FIG-55 sheared cross-firing maps
# --------------------------------------------------------------------------


def test_synthetic_stack_means_the_sheared_pair_maps(engine: STCEngine) -> None:
    """Each active transmitter contributes its own sheared window's map."""
    shape = (engine.n_slowness, engine.n_times)
    # depth_index=3 with nshots=3 uses firings 2, 3, 4 — sheared starts 2, 3, 4.
    pairs = [(2, 2), (3, 3), (4, 4)]
    maps = {(j, s): np.full(shape, 0.1 * j + 0.01 * s, dtype=np.float32) for j, s in pairs}
    # Decoys: same shots keyed with unsheared starts must never join the mean.
    maps[(4, 3)] = np.full(shape, 9.0, dtype=np.float32)
    anchors = {j: 1000.0 for j in range(6)}
    stacked = transmitter_synthetic_stack(engine, maps, anchors, 3, 6)
    assert stacked is not None
    expected = np.mean([maps[k] for k in pairs], axis=0)
    assert np.allclose(stacked, expected, atol=1e-6)
    assert not np.allclose(stacked, maps[(4, 3)][slice(None)], atol=1e-6)


def test_synthetic_stack_aligns_a_late_shot(engine: STCEngine) -> None:
    """A late firing's map is time-aligned to the window median before stacking."""
    shape = (engine.n_slowness, engine.n_times)
    di = 1
    t_step = engine.params.t_step
    base = np.full(shape, 0.3, dtype=np.float32)
    # The late firing's ridge sits one time column later...
    late = np.zeros(shape, dtype=np.float32)
    late[:, 1:] = base[:, :-1]
    maps = {(0, 2): base, (1, 3): base, (2, 4): late}
    # ...and arrived t_step later, so alignment moves it back to the median.
    anchors = {0: 1000.0, 1: 1000.0, 2: 1000.0 + t_step}
    stacked = transmitter_synthetic_stack(engine, maps, anchors, di, 6)
    assert stacked is not None
    # The aligned late firing recovers its ridge exactly; only the zero-filled
    # trailing column differs from the on-time maps.
    assert np.allclose(stacked[:, :-1], base[:, :-1], atol=1e-6)
    assert np.allclose(stacked[:, -1], 2.0 / 3.0 * 0.3, atol=1e-6)


def test_synthetic_stack_keeps_anchor_outliers_in_the_selected_window(engine: STCEngine) -> None:
    shape = (engine.n_slowness, engine.n_times)
    maps = {(j, sheared_start(13, 7, j - 1)): np.full(shape, 0.5, dtype=np.float32) for j in (0, 1, 2)}
    maps[(3, sheared_start(13, 7, 2))] = np.full(shape, 5.0, dtype=np.float32)
    # A two-cell anchor spread used to exceed the rejection tolerance. It now
    # changes only the map alignment: all four selected, measurable shots stay.
    anchors = {0: 1000.0, 1: 1000.0, 2: 1000.0, 3: 1000.0 + 2 * engine.params.t_step}
    stacked = transmitter_synthetic_stack(engine, maps, anchors, 1, 6)
    assert stacked is not None
    assert np.allclose(stacked[:, 2:-2], 1.625, atol=1e-6)


def test_synthetic_stack_never_blocks_on_a_lone_firing(engine: STCEngine) -> None:
    """One usable firing still produces a synthetic map — stacking never gates."""
    shape = (engine.n_slowness, engine.n_times)
    maps = {(3, 3): np.full(shape, 0.25, dtype=np.float32)}
    # Three in-window firings have anchors, but only one has a primed sheared
    # map here, so the stack still computes from that available map.
    anchors = {2: 1000.0, 3: 1000.0, 5: 9000.0, 4: float("nan"), 1: float("nan"), 0: float("nan")}
    stacked = transmitter_synthetic_stack(engine, maps, anchors, 3, 6)
    assert stacked is not None
    assert np.allclose(stacked, 0.25, atol=1e-6)


def test_synthetic_stack_returns_none_without_any_first_break(engine: STCEngine) -> None:
    shape = (engine.n_slowness, engine.n_times)
    maps = {(j, 3): np.full(shape, 0.5, dtype=np.float32) for j in range(4)}
    anchors = {j: float("nan") for j in range(4)}
    assert transmitter_synthetic_stack(engine, maps, anchors, 2, 4) is None


# --------------------------------------------------------------------------
# User-decided stacking counts
# --------------------------------------------------------------------------


def test_validate_menus_the_user_settable_counts() -> None:
    """NRSA and the transmitter stack are odd user choices."""
    geometry = AcousticGeometry(sp_m=SONICSCANNER_SP_M.copy())
    for nrsa in (3, 5, 7, 9, 11, 13):
        STCParams(nrsa=nrsa).validate(geometry)
    for bad in (1, 2, 4, 8, 15):
        with pytest.raises(ValueError, match="odd number of receivers"):
            STCParams(nrsa=bad).validate(geometry)
    for nshots in (1, 3, 5, 7, 9, 11, 13):
        STCParams(nshots=nshots).validate(geometry)
    for bad in (0, 2, 4, 14):
        with pytest.raises(ValueError, match="transmitter stack"):
            STCParams(nshots=bad).validate(geometry)


def test_usable_shots_window_is_the_chosen_level_count(engine: STCEngine) -> None:
    """Both stackers share the gate, so the chosen count shapes both windows.

    With no explicit count the gate stays in sync with the transmitter
    stack's window; a level count of 1 collapses to the centred shot.
    """
    anchors = {j: 1000.0 for j in range(6)}
    for depth_index, count in ((2, 3), (3, 5)):
        kept, detail = usable_shots(engine, anchors, depth_index, 6, levels=count)
        expected = list(range(depth_index - count // 2, depth_index + count // 2 + 1))
        assert detail["window"] == expected
        assert kept == expected
    _, default_detail = usable_shots(engine, anchors, 2, 6)
    assert default_detail["window"] == list(range(6))  # nshots=7 clamped at the edge
    kept, detail = usable_shots(engine, anchors, 2, 6, levels=1)
    assert detail["window"] == [2]
    assert kept == [2]
