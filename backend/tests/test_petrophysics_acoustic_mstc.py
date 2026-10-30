"""Contract tests for the MSTC waveform-array gather engine.

The gather layer is deliberately deterministic: every test below can name the
exact waveform row it expects, so a swap of receiver order, an off-by-one in
NRSA, or a depth-reference drift fails loudly.
"""
from __future__ import annotations

import numpy as np
import pytest

from petrophysics.acoustic import (
    NRSA_CHOICES,
    NRSA_COUNTS,
    NRSA_FULL,
    SONICSCANNER_N_RECEIVERS,
    SONICSCANNER_PITCH_M,
    SONICSCANNER_REFERENCE_INDEX,
    SONICSCANNER_REFERENCE_RECEIVER,
    SONICSCANNER_SP_M,
    AcousticGeometry,
    MstcBoundaryError,
    MstcConfig,
    MstcConfigError,
    MstcInputError,
    MstcMode,
    MstcWaveformSet,
    STCEngine,
    STCParams,
    default_spacing_m,
    gather_mstc_matrix,
    gather_mstc_stack,
    parse_nrsa,
)

N_LEVELS = 21
CENTER = 10
N_SAMPLES = 32
N_RX = 13


def ramp_volume(
    *,
    n_levels: int = N_LEVELS,
    n_receivers: int = N_RX,
    n_samples: int = N_SAMPLES,
    center: int | None = CENTER,
) -> tuple[MstcWaveformSet, np.ndarray, np.ndarray]:
    """A gather whose every sample identifies its (level, receiver, sample).

    ``data[d, r, s] = d*1000 + r*10 + s*0.001`` makes row identity exact, so a
    test can assert the selected receivers without relying on correlation.
    """
    sample = np.arange(n_samples, dtype=float)
    data = np.empty((n_levels, n_receivers, n_samples), dtype=float)
    for level in range(n_levels):
        for receiver in range(n_receivers):
            data[level, receiver] = level * 1000.0 + receiver * 10.0 + sample * 0.001
    depths = 100.0 + np.arange(n_levels, dtype=float) * SONICSCANNER_PITCH_M
    return (
        MstcWaveformSet(data, depths_m=depths, center_index=center),
        data,
        depths,
    )


# --------------------------------------------------------------------------
# Tool constants and configuration controller
# --------------------------------------------------------------------------


def test_sonicscanner_geometry_constants() -> None:
    assert SONICSCANNER_N_RECEIVERS == 13
    assert SONICSCANNER_REFERENCE_RECEIVER == 7
    assert SONICSCANNER_REFERENCE_INDEX == 6
    assert SONICSCANNER_SP_M.size == 13
    assert np.diff(SONICSCANNER_SP_M) == pytest.approx(
        np.full(12, -SONICSCANNER_PITCH_M)
    )
    assert AcousticGeometry().ref_receiver == SONICSCANNER_REFERENCE_INDEX


def test_nrsa_choice_contract_matches_the_ui() -> None:
    assert NRSA_CHOICES == (3, 5, 7, 9, 11, "Full")
    assert NRSA_COUNTS == (3, 5, 7, 9, 11, 13)
    assert NRSA_FULL == 13
    assert parse_nrsa("Full") == 13
    assert parse_nrsa("full") == 13
    assert parse_nrsa(13) == 13
    assert parse_nrsa("7") == 7
    assert parse_nrsa(7.0) == 7
    assert MstcConfig(nrsa=7.0, start_rx_index=1.0).nrsa == 7
    with pytest.raises(MstcConfigError):
        parse_nrsa(7.5)


@pytest.mark.parametrize("nrsa", [3, 5, 7, 9, 11, 13, "Full"])
def test_config_accepts_every_supported_nrsa(nrsa: int | str) -> None:
    config = MstcConfig(nrsa=nrsa)
    assert config.nrsa == (13 if nrsa == "Full" else nrsa)
    assert config.nrsa_label == ("Full" if config.nrsa == 13 else str(nrsa))
    assert config.k_mid == config.nrsa // 2


@pytest.mark.parametrize("nrsa", [0, 1, 2, 4, 6, 12, 14, -3, "12", "bad", None, True])
def test_config_rejects_invalid_nrsa(nrsa: object) -> None:
    with pytest.raises(MstcConfigError):
        MstcConfig(nrsa=nrsa)  # type: ignore[arg-type]


def test_config_start_receiver_range_is_geometry_aware() -> None:
    assert MstcConfig(nrsa=7, start_rx_index=7).receiver_window == (7, 13)
    assert MstcConfig(nrsa=13, start_rx_index=1).receiver_window == (1, 13)
    assert MstcConfig(nrsa=3, start_rx_index=11).receiver_window == (11, 13)
    for nrsa, bad_start in ((7, 8), (7, 0), (13, 2), (3, 12)):
        with pytest.raises(MstcConfigError):
            MstcConfig(nrsa=nrsa, start_rx_index=bad_start)


def test_config_dynamic_selection_returns_new_validated_copies() -> None:
    base = MstcConfig(nrsa=7, start_rx_index=1)
    wider = base.with_nrsa(9)
    assert base.nrsa == 7 and base.start_rx_index == 1
    assert wider.nrsa == 9 and wider.start_rx_index == 1
    assert base.with_mode("T-Mode").mode is MstcMode.TRANSMITTER
    assert base.with_start_rx_index(4).receiver_window == (4, 10)
    selected = base.select(mode="T", nrsa=11, start_rx_index=2)
    assert selected.mode is MstcMode.TRANSMITTER
    assert selected.nrsa == 11
    assert selected.start_rx_index == 2


def test_full_choice_revalidates_the_existing_start() -> None:
    assert MstcConfig(nrsa=7, start_rx_index=1).with_nrsa("Full").nrsa == 13
    with pytest.raises(MstcConfigError):
        MstcConfig(nrsa=7, start_rx_index=4).with_nrsa("Full")


def test_mode_aliases_normalise() -> None:
    assert MstcMode.parse("R") is MstcMode.RECEIVER
    assert MstcMode.parse("receiver mode") is MstcMode.RECEIVER
    assert MstcMode.parse("T") is MstcMode.TRANSMITTER
    assert MstcMode.parse("transmitter-mode") is MstcMode.TRANSMITTER
    with pytest.raises(MstcConfigError):
        MstcMode.parse("both")


def test_valid_depth_indices_leave_the_transmitter_margin() -> None:
    receiver = MstcConfig(mode="R-Mode", nrsa=7)
    assert receiver.valid_depth_indices(N_LEVELS) == range(N_LEVELS)
    transmitter = MstcConfig(mode="T-Mode", nrsa=7)
    assert transmitter.valid_depth_indices(N_LEVELS) == range(3, N_LEVELS - 3)
    assert transmitter.is_depth_available(2, N_LEVELS) is False
    assert transmitter.is_depth_available(3, N_LEVELS) is True
    assert transmitter.is_depth_available(N_LEVELS - 4, N_LEVELS) is True
    assert transmitter.is_depth_available(N_LEVELS - 3, N_LEVELS) is False
    assert MstcConfig(mode="T-Mode", nrsa=13).valid_depth_indices(5) == range(0)


def test_default_spacing_matches_the_vendor_table_bit_for_bit() -> None:
    assert np.array_equal(default_spacing_m(13), SONICSCANNER_SP_M)
    smaller = default_spacing_m(7)
    assert smaller[-1] == SONICSCANNER_SP_M[-1]
    assert np.diff(smaller) == pytest.approx(
        np.full(6, -SONICSCANNER_PITCH_M)
    )


# --------------------------------------------------------------------------
# Receiver mode (R-Mode)
# --------------------------------------------------------------------------


def test_receiver_stack_matches_figure_54_seven_by_seven_geometry() -> None:
    volume, data, depths = ramp_volume()
    stack = gather_mstc_stack(volume, "R-Mode", 7, 4, depth_index=CENTER)

    assert stack.measurement_count == 49
    assert stack.receiver_subarrays == (
        tuple(range(7, 14)), tuple(range(6, 13)), tuple(range(5, 12)),
        tuple(range(4, 11)), tuple(range(3, 10)), tuple(range(2, 9)),
        tuple(range(1, 8)),
    )
    for position, gather in enumerate(stack.gathers):
        for receiver_row in range(7):
            assert np.array_equal(
                gather.matrix[receiver_row],
                data[CENTER - 3 + position, 6 - position + receiver_row],
            )
    assert stack.z_out_m == pytest.approx(depths[CENTER] + SONICSCANNER_SP_M[6])


@pytest.mark.parametrize("nrsa", [3, 5, 7, 9, 11, 13])
def test_every_nrsa_builds_the_requested_square_measurement_count(nrsa: int) -> None:
    volume, _, _ = ramp_volume()
    stack = gather_mstc_stack(volume, "R", nrsa, (N_RX - nrsa) // 2 + 1)
    assert len(stack.gathers) == nrsa
    assert all(gather.shape == (nrsa, N_SAMPLES) for gather in stack.gathers)
    assert stack.measurement_count == nrsa * nrsa


def test_receiver_mode_gathers_the_exact_physical_subarray() -> None:
    volume, data, _ = ramp_volume()
    gather = gather_mstc_matrix(volume, "R-Mode", 7, 4)

    assert gather.shape == (7, N_SAMPLES)
    assert gather.receiver_indices == tuple(range(4, 11))
    for row in range(7):
        assert np.array_equal(gather.matrix[row], data[CENTER, 3 + row])
    assert np.array_equal(
        gather.firing_depths_m, np.full(7, volume.depths_m[CENTER])
    )


def test_receiver_mode_default_start_is_receiver_one() -> None:
    volume, data, _ = ramp_volume()
    gather = gather_mstc_matrix(volume, "R", 7)

    assert gather.receiver_indices == tuple(range(1, 8))
    assert np.array_equal(gather.matrix[0], data[CENTER, 0])


def test_receiver_mode_z_out_uses_the_subarray_midpoint_spacing() -> None:
    volume, _, depths = ramp_volume()
    gather = gather_mstc_matrix(volume, "R-Mode", 7, 4)

    # start=4, nrsa=7 -> midpoint R7 -> spacing index 6.
    assert gather.z_out_m == pytest.approx(
        depths[CENTER] + SONICSCANNER_SP_M[6]
    )
    assert gather.z_out == gather.z_out_m

    shallow = gather_mstc_matrix(volume, "R-Mode", 7, 1)
    assert shallow.z_out_m == pytest.approx(
        depths[CENTER] + SONICSCANNER_SP_M[3]
    )


def test_receiver_mode_offsets_are_positive_receiver_separations() -> None:
    volume, _, _ = ramp_volume()
    gather = gather_mstc_matrix(volume, "R-Mode", 5, 3)

    expected_m = np.arange(5, dtype=float) * SONICSCANNER_PITCH_M
    assert gather.relative_offsets_m == pytest.approx(expected_m)
    assert gather.relative_offsets_ft == pytest.approx(expected_m * 3.28084)


def test_receiver_mode_full_array_uses_all_thirteen_receivers() -> None:
    volume, data, depths = ramp_volume()
    gather = gather_mstc_matrix(volume, "R-Mode", "Full", 1)

    assert gather.shape == (13, N_SAMPLES)
    assert gather.receiver_indices == tuple(range(1, 14))
    for row in range(13):
        assert np.array_equal(gather.matrix[row], data[CENTER, row])
    assert gather.z_out_m == pytest.approx(
        depths[CENTER] + SONICSCANNER_SP_M[6]
    )


def test_receiver_mode_accepts_a_single_two_dimensional_firing() -> None:
    volume, data, _ = ramp_volume()
    single = MstcWaveformSet.single_shot(data[CENTER], depth_m=1234.5)
    gather = gather_mstc_matrix(single, "R-Mode", 5, 2)

    assert gather.shape == (5, N_SAMPLES)
    assert gather.receiver_indices == tuple(range(2, 7))
    assert gather.z_out_m == pytest.approx(1234.5 + SONICSCANNER_SP_M[3])


def test_raw_three_dimensional_array_uses_the_vendor_spacing_by_default() -> None:
    _, data, _ = ramp_volume()
    gather = gather_mstc_matrix(data, "R-Mode", 7, 4, depth_index=CENTER)

    # Without explicit depths the set uses its documented relative depth axis.
    assert np.array_equal(MstcWaveformSet(data).spacing_m, SONICSCANNER_SP_M)
    assert gather.receiver_indices == tuple(range(4, 11))
    assert gather.z_out_m == pytest.approx(
        CENTER * SONICSCANNER_PITCH_M + SONICSCANNER_SP_M[6]
    )


def test_config_gather_uses_the_controller_state() -> None:
    volume, data, _ = ramp_volume()
    config = MstcConfig(mode="T-Mode", nrsa=5, start_rx_index=3)
    gather = config.gather(volume, depth_index=CENTER)

    assert gather.mode is MstcMode.TRANSMITTER
    assert gather.nrsa == 5
    assert gather.receiver_indices == tuple(range(3, 8))
    assert np.array_equal(gather.matrix[2], data[CENTER, 4])


# --------------------------------------------------------------------------
# Transmitter mode (T-Mode / synthetic aperture)
# --------------------------------------------------------------------------


def test_transmitter_mode_is_the_receiver_trajectory_diagonal() -> None:
    volume, data, depths = ramp_volume()
    gather = gather_mstc_matrix(volume, "T-Mode", 7, 4)

    lo = CENTER - 3
    assert gather.shape == (7, N_SAMPLES)
    assert gather.receiver_indices == tuple(range(4, 11))
    for row in range(7):
        # Firing level lo+row, receiver R4+row: the sheared-window midpoint.
        assert np.array_equal(gather.matrix[row], data[lo + row, 3 + row])
    assert np.array_equal(gather.firing_depths_m, depths[lo:CENTER + 4])


def test_transmitter_mode_z_out_is_the_firing_midpoint() -> None:
    volume, _, depths = ramp_volume()
    gather = gather_mstc_matrix(volume, "T-Mode", 7, 4)

    assert gather.z_out_m == pytest.approx(depths[CENTER])
    assert gather.z_out_m == pytest.approx(
        0.5 * (gather.firing_depths_m[0] + gather.firing_depths_m[-1])
    )


def test_transmitter_mode_offsets_are_firing_depth_separations() -> None:
    volume, _, _ = ramp_volume()
    gather = gather_mstc_matrix(volume, "T-Mode", 5, 2)

    expected_m = np.arange(5, dtype=float) * SONICSCANNER_PITCH_M
    assert gather.relative_offsets_m == pytest.approx(expected_m)
    assert gather.relative_offsets_ft == pytest.approx(expected_m * 3.28084)


def test_transmitter_mode_full_array_walks_r1_to_r13() -> None:
    volume, data, depths = ramp_volume()
    gather = gather_mstc_matrix(volume, "T-Mode", "Full", 1)

    lo = CENTER - 6
    assert gather.shape == (13, N_SAMPLES)
    assert gather.receiver_indices == tuple(range(1, 14))
    for row in range(13):
        assert np.array_equal(gather.matrix[row], data[lo + row, row])
    assert gather.z_out_m == pytest.approx(depths[CENTER])


def test_transmitter_mode_off_centre_aperture_uses_the_selected_window() -> None:
    volume, data, depths = ramp_volume()
    gather = gather_mstc_matrix(volume, "T-Mode", 3, 11)

    li = CENTER - 1
    assert gather.receiver_indices == (11, 12, 13)
    for row in range(3):
        assert np.array_equal(gather.matrix[row], data[li + row, 10 + row])
    assert gather.z_out_m == pytest.approx(depths[CENTER])


def test_transmitter_mode_accepts_a_pre_cut_nrsa_window_without_depth_index() -> None:
    volume, data, depths = ramp_volume()
    window = MstcWaveformSet(
        data[CENTER - 3:CENTER + 4],
        depths_m=depths[CENTER - 3:CENTER + 4],
    )
    gather = gather_mstc_matrix(window, "T-Mode", 7, 4)

    assert gather.z_out_m == pytest.approx(depths[CENTER])
    assert gather.receiver_indices == tuple(range(4, 11))


# --------------------------------------------------------------------------
# Boundaries and invalid input
# --------------------------------------------------------------------------


@pytest.mark.parametrize("center", [0, 1, 2, N_LEVELS - 3, N_LEVELS - 2, N_LEVELS - 1])
def test_transmitter_mode_refuses_to_pad_at_depth_boundaries(center: int) -> None:
    volume, _, _ = ramp_volume(center=center)
    with pytest.raises(MstcBoundaryError, match="never pads or repeats shots"):
        gather_mstc_matrix(volume, "T-Mode", 7, 4)


def test_transmitter_mode_works_at_the_first_and_last_valid_level() -> None:
    volume, _, depths = ramp_volume()
    first = gather_mstc_matrix(volume, "T-Mode", 7, 4, depth_index=3)
    last = gather_mstc_matrix(volume, "T-Mode", 7, 4, depth_index=N_LEVELS - 4)
    assert first.z_out_m == pytest.approx(depths[3])
    assert last.z_out_m == pytest.approx(depths[N_LEVELS - 4])


def test_receiver_mode_has_no_transmitter_margin() -> None:
    volume, _, depths = ramp_volume(center=0)
    gather = gather_mstc_matrix(volume, "R-Mode", 7, 4)
    assert gather.z_out_m == pytest.approx(depths[0] + SONICSCANNER_SP_M[6])


def test_multi_level_set_without_center_or_depth_index_is_rejected() -> None:
    volume, data, depths = ramp_volume(center=None)
    with pytest.raises(MstcInputError, match="depth_index"):
        gather_mstc_matrix(volume, "R-Mode", 7, 1)
    with pytest.raises(MstcInputError, match="depth_index"):
        gather_mstc_matrix(volume, "T-Mode", 7, 1)
    assert gather_mstc_matrix(volume, "R-Mode", 7, 1, depth_index=4).z_out_m > 0


def test_depth_index_outside_the_log_is_a_boundary_error() -> None:
    volume, _, _ = ramp_volume()
    for depth_index in (-1, N_LEVELS):
        with pytest.raises(MstcBoundaryError):
            gather_mstc_matrix(volume, "R-Mode", 7, 1, depth_index=depth_index)
        with pytest.raises(MstcBoundaryError):
            gather_mstc_matrix(volume, "T-Mode", 7, 1, depth_index=depth_index)


def test_waveform_set_rejects_bad_shapes_and_depth_axes() -> None:
    data = np.zeros((N_LEVELS, N_RX, N_SAMPLES))
    with pytest.raises(MstcInputError):
        MstcWaveformSet(np.zeros((2, 3, 4, 5)))
    with pytest.raises(MstcInputError):
        MstcWaveformSet(data, depths_m=np.zeros(N_LEVELS - 1))
    with pytest.raises(MstcInputError):
        MstcWaveformSet(data, depths_m=np.arange(N_LEVELS)[::-1].astype(float))
    with pytest.raises(MstcInputError):
        MstcWaveformSet(data, spacing_m=np.zeros(N_RX))
    with pytest.raises(MstcInputError):
        MstcWaveformSet(data, spacing_m=np.arange(N_RX - 1, dtype=float))
    out_of_order = np.arange(N_RX, dtype=float)
    out_of_order[2] = 0.5
    with pytest.raises(MstcInputError):
        MstcWaveformSet(data, spacing_m=out_of_order)
    with pytest.raises(MstcInputError):
        MstcWaveformSet(np.zeros((N_LEVELS, N_RX, 0)))
    with pytest.raises(MstcInputError):
        MstcWaveformSet(np.zeros((N_LEVELS, N_RX, N_SAMPLES), dtype=complex))
    with pytest.raises(MstcInputError):
        MstcWaveformSet(data, center_index=N_LEVELS)


def test_gather_matrix_is_an_independent_contiguous_copy() -> None:
    volume, data, _ = ramp_volume()
    source = volume.data.copy()
    volume = MstcWaveformSet(source, depths_m=volume.depths_m, center_index=CENTER)
    gather = gather_mstc_matrix(volume, "R-Mode", 7, 4)
    expected = gather.matrix.copy()

    source[CENTER, 3:10, :] = -999.0
    assert np.array_equal(gather.matrix, expected)
    assert gather.matrix.flags["C_CONTIGUOUS"]


def test_gather_preserves_the_input_sample_dtype() -> None:
    data = np.arange(N_LEVELS * N_RX * N_SAMPLES, dtype=np.int16).reshape(
        N_LEVELS, N_RX, N_SAMPLES
    )
    volume = MstcWaveformSet(data, center_index=CENTER)
    receiver = gather_mstc_matrix(volume, "R-Mode", 7, 4)
    transmitter = gather_mstc_matrix(volume, "T-Mode", 7, 4)
    assert receiver.matrix.dtype == np.int16
    assert transmitter.matrix.dtype == np.int16


def test_index_of_depth_is_exact_and_plain_english() -> None:
    volume, _, depths = ramp_volume()
    assert volume.index_of_depth(depths[CENTER]) == CENTER
    with pytest.raises(MstcInputError, match="not on this waveform set"):
        volume.index_of_depth(depths[CENTER] + 0.01)


def test_config_gather_rejects_a_mismatched_receiver_count() -> None:
    volume, _, _ = ramp_volume()
    config = MstcConfig(nrsa=7, n_receivers=7)
    with pytest.raises(MstcConfigError, match="targets 7 receivers"):
        config.gather(volume)


# --------------------------------------------------------------------------
# STC handoff
# --------------------------------------------------------------------------


def test_gather_unpacks_as_matrix_and_z_out() -> None:
    volume, _, _ = ramp_volume()
    gather = gather_mstc_matrix(volume, "R-Mode", 7, 4)
    matrix, z_out = gather
    assert matrix is gather.matrix
    assert z_out == gather.z_out_m


def test_gather_matrix_feeds_the_stc_kernel() -> None:
    volume, data, _ = ramp_volume(n_samples=64)
    engine = STCEngine(
        AcousticGeometry(n_samples=64, dt_us=10.0),
        STCParams(nrsa=7),
    )
    for mode in ("R-Mode", "T-Mode"):
        gather = gather_mstc_matrix(volume, mode, 7, 4)
        coherent = engine.stc_map(
            gather.matrix.astype(float),
            0,
            gather.nrsa,
            gather.relative_offsets_ft,
        )
        assert coherent.shape == (engine.n_slowness, engine.n_times)
        assert np.all(np.isfinite(coherent))
        assert coherent.min() >= 0.0 and coherent.max() <= 1.0
    # Keep the reference to the synthetic data used by the gather, so the
    # fixture cannot be silently changed without this test seeing it.
    assert data.shape == (N_LEVELS, N_RX, 64)
