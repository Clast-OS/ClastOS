"""Depth alignment algorithms — tie-point warping for log depth matching.

Pure scientific computation: no FastAPI, no database, no project IO.
"""
from .assist import (
    alignment_score,
    anchor_set_monotonic,
    downsample_series,
    merge_anchor_ops,
    nearest_anchor_sample_distance,
)
from .warp import map_ref_to_target_depth, prepare_anchors, warp_to_reference

__all__ = [
    "alignment_score",
    "anchor_set_monotonic",
    "downsample_series",
    "map_ref_to_target_depth",
    "merge_anchor_ops",
    "nearest_anchor_sample_distance",
    "prepare_anchors",
    "warp_to_reference",
]
