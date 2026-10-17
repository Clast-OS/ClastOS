"""Depth alignment algorithms — tie-point warping for log depth matching.

Pure scientific computation: no FastAPI, no database, no project IO.
"""
from .warp import extend_warp_grid, map_ref_to_target_depth, map_target_to_ref_depth, prepare_anchors, warp_to_reference

__all__ = [
    "extend_warp_grid",
    "map_ref_to_target_depth",
    "map_target_to_ref_depth",
    "prepare_anchors",
    "warp_to_reference",
]
