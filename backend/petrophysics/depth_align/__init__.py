"""Depth alignment algorithms — tie-point warping for log depth matching.

Pure scientific computation: no FastAPI, no database, no project IO.
"""
from .warp import map_ref_to_target_depth, prepare_anchors, warp_to_reference

__all__ = ["map_ref_to_target_depth", "prepare_anchors", "warp_to_reference"]
