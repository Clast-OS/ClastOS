"""Unit coverage for acoustic peak picking, physics gates, and tracking.

Expected values are derived in the tests from the picker contract, never by
calling the implementation twice.
"""
from __future__ import annotations

import numpy as np
import pytest

from petrophysics.acoustic import SONICSCANNER_SP_M, AcousticGeometry, STCEngine, STCParams
from petrophysics.acoustic.picks import (
    empty_gap_stats,
    gap_reason,
    guided,
    intercept_time,
    local_maxima,
    median_filter_nan,
    pick_p,
    refine,
    track,
)


def small_engine(**overrides) -> STCEngine:
    """A compact engine so pick tests stay readable and fast."""
    params = dict(
        s_min=100.0,
        s_max=200.0,
        s_step=10.0,
        t_min=1000.0,
        t_max=2600.0,
        t_step=100.0,
        p_lo=100.0,
        p_hi=140.0,
        s_lo=150.0,
        s_hi=200.0,
        win_us=200.0,
        nrsa=5,
    )
    params.update(overrides)
    return STCEngine(AcousticGeometry(sp_m=SONICSCANNER_SP_M.copy()), STCParams(**params))


def profile_with_peaks(peaks: dict[int, float], n: int = 11) -> np.ndarray:
    """A slowness profile with triangular peaks at the given indices."""
    out = np.zeros(n)
    for index, height in peaks.items():
        out[index] = height
        if index - 1 >= 0:
            out[index - 1] = max(out[index - 1], height * 0.5)
        if index + 1 < n:
            out[index + 1] = max(out[index + 1], height * 0.5)
    return out


# --------------------------------------------------------------------------
# local_maxima / refine
# --------------------------------------------------------------------------


def test_local_maxima_finds_interior_peaks() -> None:
    engine = small_engine()
    profile = profile_with_peaks({2: 0.8, 7: 0.5})
    found = local_maxima(profile, engine.slowness, 100.0, 200.0)
    assert found == [2, 7]


def test_local_maxima_respects_band_limits() -> None:
    engine = small_engine()
    profile = profile_with_peaks({2: 0.8, 7: 0.9})
    found = local_maxima(profile, engine.slowness, 150.0, 200.0)
    assert found == [7]


def test_local_maxima_excludes_a_slowness_band() -> None:
    engine = small_engine()
    profile = profile_with_peaks({2: 0.8, 7: 0.9})
    found = local_maxima(profile, engine.slowness, 100.0, 200.0, exclude=120.0, exclude_width=20.0)
    assert found == [7]


def test_local_maxima_falls_back_to_band_maximum() -> None:
    engine = small_engine()
    # Monotonic ramp: no interior local maximum exists.
    profile = np.linspace(0.1, 0.9, 11)
    found = local_maxima(profile, engine.slowness, 100.0, 150.0)
    assert found == [int(np.argmax(profile[engine.slowness <= 150.0]))]


def test_local_maxima_empty_band_returns_nothing() -> None:
    engine = small_engine()
    profile = profile_with_peaks({2: 0.8})
    assert local_maxima(profile, engine.slowness, 900.0, 1000.0) == []


def test_refine_moves_toward_the_steeper_shoulder() -> None:
    engine = small_engine()
    profile = np.array([0.0, 0.2, 0.8, 0.5, 0.0])
    sl = np.array([100.0, 110.0, 120.0, 130.0, 140.0])
    refined = refine(2, profile, sl)
    assert 120.0 < refined < 130.0


def test_refine_returns_grid_value_at_edges() -> None:
    sl = np.array([100.0, 110.0, 120.0])
    assert refine(0, np.array([1.0, 0.5, 0.1]), sl) == 100.0
    assert refine(2, np.array([0.1, 0.5, 1.0]), sl) == 120.0


def test_refine_flat_peak_stays_on_grid() -> None:
    sl = np.array([100.0, 110.0, 120.0, 130.0, 140.0])
    profile = np.array([0.0, 0.5, 0.5, 0.5, 0.0])
    assert refine(2, profile, sl) == 120.0


# --------------------------------------------------------------------------
# Physics gates
# --------------------------------------------------------------------------


def test_intercept_time_reads_the_time_grid() -> None:
    engine = small_engine()
    tau = np.array([3, 3, 3])
    assert intercept_time(tau, 0, engine.times) == pytest.approx(1300.0)


def test_gap_reason_weak_wins_first() -> None:
    engine = small_engine()
    profile = profile_with_peaks({2: 0.1})
    assert gap_reason(profile, np.array([3] * 11), 2, engine) == "weak"


def test_gap_reason_mud_rejects_slow_head_waves() -> None:
    engine = small_engine(mud_dt=115.0)
    profile = profile_with_peaks({2: 0.8})  # 120 us/ft >= mud
    assert gap_reason(profile, np.array([3] * 11), 2, engine) == "mud"


def test_gap_reason_t0lo_rejects_impossible_intercept() -> None:
    engine = small_engine(t0_min=0.0, t0_max=1000.0)
    profile = profile_with_peaks({2: 0.8})
    # tau = 1000 us, s = 120 us/ft, zref ~= 10.78 ft -> intercept ~= -294 us.
    assert gap_reason(profile, np.array([0] * 11), 2, engine) == "t0lo"


def test_gap_reason_t0hi_rejects_late_arrivals() -> None:
    engine = small_engine(t0_min=-1000.0, t0_max=100.0)
    profile = profile_with_peaks({2: 0.8})
    # tau = 2600 us -> intercept ~= 1307 us, well past the 100 us ceiling.
    assert gap_reason(profile, np.array([16] * 11), 2, engine) == "t0hi"


def test_gap_reason_accepts_a_physical_head_wave() -> None:
    engine = small_engine()
    profile = profile_with_peaks({2: 0.8})
    assert gap_reason(profile, np.array([3] * 11), 2, engine) is None


# --------------------------------------------------------------------------
# pick_p / guided
# --------------------------------------------------------------------------


def test_pick_p_takes_the_fastest_strong_peak() -> None:
    engine = small_engine()
    profile = profile_with_peaks({2: 0.8, 3: 0.7})
    tau = np.array([3] * 11)
    value, index, _tau, reason = pick_p(profile, tau, engine)
    assert reason is None
    assert index == 2
    # Parabolic refinement on (0.4, 0.8, 0.7) moves +0.3 of a step past 120.
    assert value == pytest.approx(123.0, abs=1e-9)


def test_pick_p_drops_weak_secondary_peaks() -> None:
    engine = small_engine()
    # 0.5 is below max(0.85 * 0.9, 0.35) = 0.765, so it is not a candidate.
    profile = profile_with_peaks({2: 0.9, 3: 0.5})
    tau = np.array([3] * 11)
    _value, index, _tau, reason = pick_p(profile, tau, engine)
    assert reason is None
    assert index == 2


def test_pick_p_returns_gap_when_every_peak_is_rejected() -> None:
    engine = small_engine(mud_dt=110.0)
    profile = profile_with_peaks({2: 0.9})
    stats = empty_gap_stats()
    value, index, _tau, reason = pick_p(profile, np.array([3] * 11), engine, stats)
    assert np.isnan(value) and index == -1
    assert reason == "mud"
    assert stats["mud"] == 1


def test_guided_prefers_the_candidate_nearest_the_prior() -> None:
    engine = small_engine()
    profile = profile_with_peaks({2: 0.9, 7: 0.8})
    # tau = 1800 us keeps both 120 us/ft and 170 us/ft inside the intercept
    # window; the prior alone decides which one wins.
    value, index, _tau, reason = guided(
        profile, np.array([8] * 11), engine, 100.0, 200.0, prior=170.0
    )
    assert reason is None
    assert index == 7
    assert value == pytest.approx(170.0, abs=1.0)


def test_guided_without_prior_takes_the_strongest() -> None:
    engine = small_engine()
    profile = profile_with_peaks({2: 0.9, 7: 0.8})
    _value, index, _tau, reason = guided(
        profile, np.array([3] * 11), engine, 100.0, 200.0, prior=None
    )
    assert reason is None
    assert index == 2


def test_guided_records_a_band_gap_when_no_candidate_qualifies() -> None:
    engine = small_engine()
    profile = profile_with_peaks({2: 0.9})
    stats = empty_gap_stats()
    guided(profile, np.array([3] * 11), engine, 180.0, 200.0, prior=None, stats=stats)
    assert stats["weak"] == 1


# --------------------------------------------------------------------------
# Despiking
# --------------------------------------------------------------------------


def test_median_filter_nan_preserves_isolated_spikes_out() -> None:
    values = np.array([1.0, np.nan, 100.0, np.nan, 1.0])
    out = median_filter_nan(values, width=5)
    # Window 0 = [1, nan, 100] -> median 50.5; window 2 = [1, nan, 100, nan, 1]
    # -> median 1.0.
    assert out[0] == pytest.approx(50.5)
    assert out[2] == pytest.approx(1.0)


def test_median_filter_nan_all_nan_stays_nan() -> None:
    out = median_filter_nan(np.array([np.nan, np.nan, np.nan]))
    assert np.all(np.isnan(out))


# --------------------------------------------------------------------------
# Tracking
# --------------------------------------------------------------------------


def _depth_stack(n_depth: int, peak_index: int, height: float = 0.8) -> tuple[np.ndarray, np.ndarray]:
    profiles = np.stack([profile_with_peaks({peak_index: height}) for _ in range(n_depth)])
    tau = np.full((n_depth, 11), 3, dtype=np.int16)
    return profiles, tau


def test_track_picks_every_depth() -> None:
    engine = small_engine()
    profiles, tau = _depth_stack(6, peak_index=2)
    logs, stats_p, stats_s = track(profiles, tau, engine)
    assert np.all(np.isfinite(logs["P"]))
    assert np.allclose(logs["P"], 120.0, atol=1.0)
    assert stats_p["weak"] == 0


def test_track_skips_all_nan_depths() -> None:
    engine = small_engine()
    profiles, tau = _depth_stack(5, peak_index=2)
    profiles[2, :] = np.nan
    logs, _stats_p, _stats_s = track(profiles, tau, engine)
    assert np.isnan(logs["P"][2])
    assert np.isfinite(logs["P"][0])


def test_track_direction_changes_the_shear_prior_not_the_slowness_grid() -> None:
    engine = small_engine()
    profiles, tau = _depth_stack(6, peak_index=2)
    up, _p1, _s1 = track(profiles, tau, engine, direction="bottom_to_top")
    down, _p2, _s2 = track(profiles, tau, engine, direction="top_to_bottom")
    # A constant profile gives the same answer either way; the direction only
    # changes where the running shear prior starts.
    assert np.allclose(up["P"], down["P"], equal_nan=True)


def test_track_rejects_an_unknown_direction() -> None:
    engine = small_engine()
    profiles, tau = _depth_stack(3, peak_index=2)
    with pytest.raises(ValueError, match="Unknown tracking direction"):
        track(profiles, tau, engine, direction="sideways")


def test_track_records_a_band_gap_when_vp_vs_window_is_empty() -> None:
    engine = small_engine(p_lo=180.0, p_hi=200.0, s_lo=190.0, s_hi=200.0)
    # P = 190 puts the shear band at [max(190, 266), min(200, 665)] = [266, 200].
    profiles, tau = _depth_stack(4, peak_index=9)  # 190 us/ft
    tau[:] = 8  # 1800 us keeps the 190 us/ft intercept physical
    _logs, _stats_p, stats_s = track(profiles, tau, engine)
    assert stats_s["band"] == 4


def test_track_despiked_log_matches_the_nan_median() -> None:
    engine = small_engine()
    profiles, tau = _depth_stack(7, peak_index=2)
    logs, _p, _s = track(profiles, tau, engine)
    assert np.array_equal(logs["P_despiked"], median_filter_nan(logs["P"]))
