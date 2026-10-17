"""Tie-point warp tests.

The numeric vectors in this file are mirrored 1:1 in the renderer preview twin
(``src/renderer/features/depth-align/warp.test.ts``). Keep both sides in sync:
a divergence between preview and saved output would be invisible until a user
measures the saved curve.
"""
import numpy as np
import pytest

from petrophysics.depth_align import (
    extend_warp_grid,
    map_ref_to_target_depth,
    map_target_to_ref_depth,
    prepare_anchors,
    warp_to_reference,
)


def test_single_anchor_applies_constant_shift():
    warped = warp_to_reference(
        ref_depths=[1000.0, 1002.0, 1004.0],
        tgt_depths=[998.0, 1000.0, 1002.0],
        tgt_values=[10.0, 20.0, 30.0],
        anchors=[(1000.0, 998.0)],
    )
    np.testing.assert_allclose(warped, [10.0, 20.0, 30.0])


def test_two_anchors_interpolate_between_tie_points():
    warped = warp_to_reference(
        ref_depths=[1000.0, 1005.0, 1010.0],
        tgt_depths=[1000.0, 1014.0],
        tgt_values=[0.0, 14.0],
        anchors=[(1000.0, 1000.0), (1010.0, 1014.0)],
    )
    np.testing.assert_allclose(warped, [0.0, 7.0, 14.0])


def test_shift_is_held_constant_beyond_the_outer_tie_points():
    warped = warp_to_reference(
        ref_depths=[990.0, 1000.0, 1010.0, 1020.0, 1030.0],
        tgt_depths=[1000.0, 1010.0, 1018.0, 1026.0, 1036.0],
        tgt_values=[0.0, 10.0, 18.0, 26.0, 36.0],
        anchors=[(1000.0, 1010.0), (1020.0, 1026.0)],
    )
    np.testing.assert_allclose(warped, [0.0, 10.0, 18.0, 26.0, 36.0])


def test_null_sample_falls_back_to_the_non_null_neighbour():
    warped = warp_to_reference(
        ref_depths=[1000.0, 1000.5, 1001.0, 1001.5, 1002.0],
        tgt_depths=[1000.0, 1001.0, 1002.0],
        tgt_values=[5.0, float("nan"), 15.0],
        anchors=[(1000.0, 1000.0), (1002.0, 1002.0)],
    )
    np.testing.assert_allclose(warped, [5.0, 5.0, 15.0, 15.0, 15.0])


def test_depths_outside_the_target_range_stay_null():
    warped = warp_to_reference(
        ref_depths=[1000.0, 1002.0],
        tgt_depths=[1000.0, 1002.0],
        tgt_values=[1.0, 2.0],
        anchors=[(1000.0, 500.0)],
    )
    assert np.all(np.isnan(warped))


def test_partial_coverage_keeps_samples_inside_the_target_range():
    warped = warp_to_reference(
        ref_depths=[1000.0, 1002.0, 1004.0],
        tgt_depths=[1000.0, 1002.0],
        tgt_values=[1.0, 2.0],
        anchors=[(1000.0, 1000.0)],
    )
    assert warped[0] == 1.0
    assert warped[1] == 2.0
    assert np.isnan(warped[2])


def test_non_uniform_target_sampling_is_interpolated_on_real_depths():
    # The prototype assumed a uniform depthStep; this is the ClastOS fix.
    warped = warp_to_reference(
        ref_depths=[1000.0, 1001.75],
        tgt_depths=[1000.0, 1000.5, 1003.0],
        tgt_values=[0.0, 1.0, 2.0],
        anchors=[(1000.0, 1000.0), (1003.0, 1003.0)],
    )
    np.testing.assert_allclose(warped, [0.0, 1.5])


def test_single_sample_target_cannot_be_resampled():
    warped = warp_to_reference(
        ref_depths=[1000.0, 1002.0],
        tgt_depths=[1000.0],
        tgt_values=[42.0],
        anchors=[(1000.0, 1000.0)],
    )
    assert np.all(np.isnan(warped))


def test_extend_warp_grid_extends_above_when_the_shift_moves_the_target_deeper():
    # Target sits 5 deeper: its top (1000) maps back to ref 995.
    grid = extend_warp_grid(
        ref_depths=[1000.0, 1001.0, 1002.0, 1003.0, 1004.0, 1005.0],
        tgt_depths=[1000.0, 1001.0, 1002.0, 1003.0, 1004.0, 1005.0],
        anchors=[(1000.0, 1005.0)],
    )
    np.testing.assert_allclose(
        grid,
        [995.0, 996.0, 997.0, 998.0, 999.0, 1000.0, 1001.0, 1002.0, 1003.0, 1004.0, 1005.0],
    )


def test_extend_warp_grid_extends_below_when_the_shift_moves_the_target_shallower():
    grid = extend_warp_grid(
        ref_depths=[1000.0, 1001.0, 1002.0, 1003.0, 1004.0, 1005.0],
        tgt_depths=[1000.0, 1001.0, 1002.0, 1003.0, 1004.0, 1005.0],
        anchors=[(1000.0, 995.0)],
    )
    np.testing.assert_allclose(
        grid,
        [1000.0, 1001.0, 1002.0, 1003.0, 1004.0, 1005.0, 1006.0, 1007.0, 1008.0, 1009.0, 1010.0],
    )


def test_extend_warp_grid_keeps_the_reference_grid_when_the_mapped_target_stays_inside():
    ref = [1000.0, 1001.0, 1002.0, 1003.0, 1004.0, 1005.0]
    grid = extend_warp_grid(
        ref_depths=ref,
        tgt_depths=[1002.0, 1003.0, 1004.0],
        anchors=[(1000.0, 1002.0)],
    )
    np.testing.assert_allclose(grid, ref)


def test_extend_warp_grid_samples_the_extension_at_the_reference_step():
    # The target's bottom sample (1010) maps back to ref 1012.5 through the
    # held outer shift, so the grid is subdivided at 1-unit spacing.
    grid = extend_warp_grid(
        ref_depths=[1000.0, 1001.0, 1002.0, 1003.0, 1004.0, 1005.0],
        tgt_depths=[1000.0, 1002.5, 1010.0],
        anchors=[(1000.0, 1000.0), (1005.0, 1002.5)],
    )
    assert grid[0] == 1000.0
    assert grid[-1] == 1012.5
    assert grid.size == 14


def test_extend_warp_grid_caps_the_synthesized_samples():
    grid = extend_warp_grid(
        ref_depths=[0.0, 1.0, 2.0],
        tgt_depths=[0.0, 1.0],
        anchors=[(0.0, 100000.0)],
    )
    assert grid[0] == -100000.0
    assert grid[-1] == 2.0
    assert grid.size == 515


def test_map_target_to_ref_depth_inverts_exact_and_extrapolated_depths():
    prepared = prepare_anchors([(1000.0, 1010.0), (1020.0, 1026.0)])
    assert map_target_to_ref_depth(1010.0, prepared) == 1000.0
    assert map_target_to_ref_depth(1026.0, prepared) == 1020.0
    assert map_target_to_ref_depth(1018.0, prepared) == 1010.0
    assert map_target_to_ref_depth(1000.0, prepared) == 990.0
    assert map_target_to_ref_depth(1036.0, prepared) == 1030.0


def test_map_ref_to_target_depth_handles_exact_and_extrapolated_depths():
    prepared = prepare_anchors([(1000.0, 1010.0), (1020.0, 1026.0)])
    assert map_ref_to_target_depth(1000.0, prepared) == 1010.0
    assert map_ref_to_target_depth(1005.0, prepared) == 1014.0
    assert map_ref_to_target_depth(990.0, prepared) == 1000.0
    assert map_ref_to_target_depth(1030.0, prepared) == 1036.0


def test_prepare_anchors_sorts_by_reference_depth():
    prepared = prepare_anchors([(1020.0, 1026.0), (1000.0, 1010.0)])
    np.testing.assert_allclose(prepared[:, 0], [1000.0, 1020.0])
    np.testing.assert_allclose(prepared[:, 1], [1010.0, 1026.0])


@pytest.mark.parametrize("anchors, message", [
    ([], "At least one tie point"),
    ([(1000.0, 1010.0), (1000.0, 1012.0)], "strictly increasing reference"),
    ([(1000.0, 1010.0), (1020.0, 1005.0)], "strictly increasing target"),
    ([(1000.0, float("nan"))], "finite"),
])
def test_prepare_anchors_rejects_bad_tie_points(anchors, message):
    with pytest.raises(ValueError, match=message):
        prepare_anchors(anchors)
