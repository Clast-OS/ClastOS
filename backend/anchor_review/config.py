"""Configuration for the anchor review pipeline.

All thresholds and weights live here. Defaults are conservative.
"""

from __future__ import annotations

from dataclasses import dataclass


@dataclass
class ReviewConfig:
    # geometry / constraints
    stretch_min: float = 0.5
    stretch_max: float = 2.0
    snap_radius: float = 5.0
    # critic windows
    window_size: float = 120.0
    window_overlap: float = 0.2
    min_window_points: int = 8
    # proposer
    epsilon_improvement: float = 1e-3
    max_iterations: int = 3
    max_suggestions: int = 50
    coarse_smooth_window: int = 5
    # artifact mask
    spike_z: float = 4.0
    flatline_min_run: int = 6
    # VLM
    vlm_enabled: bool = False
    vlm_base_url: str = "http://127.0.0.1:8080"
    vlm_model: str = "ternary-bonsai-2-9b"
    vlm_timeout_s: float = 60.0
    vlm_max_calls_per_run: int = 20
    # scoring weights
    weight_correlation: float = 0.35
    weight_derivative_corr: float = 0.20
    weight_stretch: float = 0.15
    weight_dtw_cost: float = 0.15
    weight_density: float = 0.15
    # gating
    neighbor_tolerance: float = 0.02
    confidence_floor: float = 0.3
    # misc
    seed: int = 0

    def validate(self) -> None:
        if not (0.0 < self.stretch_min < self.stretch_max):
            raise ValueError("stretch band must satisfy 0 < min < max")
        if self.window_size <= 0:
            raise ValueError("window_size must be positive")
        if not (0.0 <= self.window_overlap < 0.5):
            raise ValueError("window_overlap must be in [0, 0.5)")
        if self.epsilon_improvement < 0:
            raise ValueError("epsilon_improvement must be >= 0")
        if self.max_iterations < 1:
            raise ValueError("max_iterations must be >= 1")

    def __post_init__(self) -> None:
        self.validate()
