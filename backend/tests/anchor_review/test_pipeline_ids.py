"""Regression tests for accepted-suggestion anchor ids.

The renderer keys anchor handles by id, and the numeric/VLM proposers mint
``auto-<n>`` ids from the current anchor count. A later review round can mint
an id an earlier round already accepted (removals shrink the count back), so
the pipeline must re-id colliding adds before they leave the backend.
"""

from __future__ import annotations

from anchor_review import pipeline as pl
from anchor_review.config import ReviewConfig
from anchor_review.types import Suggestion


def _anchors(count: int) -> list[dict]:
    return [
        {"id": f"a{i}", "depth_ref": 1000.0 + i * 10.0, "depth_target": 1001.0 + i * 10.0}
        for i in range(count)
    ]


def _run_fake_review(monkeypatch) -> list[Suggestion]:
    """Two rounds where the second re-mints the first round's accepted id."""
    rounds = [
        [
            Suggestion(action="add", anchor_id="auto-14", depth_ref=1005.0, depth_target=1005.0,
                       score_before=0.1, score_after=0.5, confidence=0.6, rationale="r1 add"),
            Suggestion(action="remove", anchor_id="a3", depth_ref=1030.0, depth_target=1031.0,
                       score_before=0.2, score_after=0.4, confidence=0.5, rationale="r1 remove"),
        ],
        [
            # After one add + one remove the anchor count is back to 14, so
            # the proposer mints auto-14 again even though round 1 accepted it.
            Suggestion(action="add", anchor_id="auto-14", depth_ref=1015.0, depth_target=1015.5,
                       score_before=0.1, score_after=0.3, confidence=0.6, rationale="r2 add"),
        ],
        [],
    ]
    calls = {"n": 0}

    def fake_propose(ref_depths, ref_values, tgt_depths, tgt_values, anchors, cfg):
        out = rounds[calls["n"]]
        calls["n"] += 1
        return list(out)

    monkeypatch.setattr(pl, "propose_numeric", fake_propose)
    monkeypatch.setattr(pl, "_gate", lambda *args, **kwargs: True)

    return pl.review(
        ref_depths=[1000.0, 1100.0],
        ref_values=[0.0, 1.0],
        tgt_depths=[1000.0, 1100.0],
        tgt_values=[0.0, 1.0],
        anchors=_anchors(14),
        cfg=ReviewConfig(max_iterations=3),
    )


def test_pipeline_reassigns_colliding_add_ids_across_rounds(monkeypatch) -> None:
    suggestions = _run_fake_review(monkeypatch)

    add_ids = [s.anchor_id for s in suggestions if s.action == "add"]
    assert len(add_ids) == 2
    assert len(set(add_ids)) == 2


def test_reviewed_suggestions_apply_to_unique_anchor_ids(monkeypatch) -> None:
    # Mirrors the renderer: apply the returned suggestions in order and make
    # sure the applied anchor list never carries a duplicate id.
    suggestions = _run_fake_review(monkeypatch)

    applied = _anchors(14)
    for s in suggestions:
        if s.action == "add":
            applied.append({"id": s.anchor_id, "depth_ref": s.depth_ref, "depth_target": s.depth_target})
        elif s.action == "remove":
            applied = [a for a in applied if a["id"] != s.anchor_id]
        elif s.action == "move":
            for a in applied:
                if a["id"] == s.anchor_id:
                    a["depth_ref"] = s.depth_ref
                    a["depth_target"] = s.depth_target

    ids = [a["id"] for a in applied]
    assert len(ids) == len(set(ids))
    # 14 original − 1 removed + 2 added.
    assert len(applied) == 15
