"""Smoke tests for the anchor_review package scaffolding."""

from __future__ import annotations

import anchor_review
from anchor_review import Anchor, ReviewConfig, Suggestion, Window
from anchor_review.config import ReviewConfig as RC
from anchor_review.types import Anchor as A
from anchor_review.warp import make_warp, stretch_ratios


def test_imports() -> None:
    assert anchor_review.__name__ == "anchor_review"


def test_review_config_defaults_and_validation() -> None:
    cfg = ReviewConfig()
    assert cfg.stretch_min == 0.5
    assert cfg.stretch_max == 2.0
    cfg.validate()
    try:
        ReviewConfig(stretch_min=2.0, stretch_max=1.0)
    except ValueError:
        pass
    else:
        raise AssertionError("expected ValueError for inverted stretch band")


def test_anchor_and_window() -> None:
    a = Anchor(id="a1", depth_ref=100.0, depth_target=102.0)
    assert a.locked is False
    w = Window(top=100.0, bottom=200.0)
    assert w.top == 100.0
    try:
        Window(top=200.0, bottom=100.0)
    except ValueError:
        pass
    else:
        raise AssertionError("expected ValueError for inverted window")


def test_warp_factory_and_stretch() -> None:
    anchors = [(100.0, 102.0), (200.0, 206.0)]
    fn = make_warp(anchors)
    assert abs(fn(150.0) - 154.0) < 1e-9
    ratios = stretch_ratios(anchors)
    assert len(ratios) == 1
    assert abs(ratios[0] - 1.04) < 1e-9


def test_suggestion_improvement() -> None:
    s = Suggestion(
        action="move",
        depth_ref=100.0,
        depth_target=102.0,
        score_before=0.5,
        score_after=0.7,
        confidence=0.8,
        rationale="test",
    )
    assert abs(s.improvement() - 0.2) < 1e-12
