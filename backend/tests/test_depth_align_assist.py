import asyncio

import numpy as np
import pytest

from petrophysics.depth_align.assist import (
    alignment_score,
    anchor_set_monotonic,
    downsample_series,
    merge_anchor_ops,
    nearest_anchor_sample_distance,
)


def test_downsample_preserves_endpoints_and_length():
    depths = list(range(0, 1000))
    values = [float(i) for i in depths]
    d, v = downsample_series(depths, values, max_points=50)
    assert len(d) <= 50
    assert d[0] == 0.0
    assert d[-1] == 999.0
    assert len(d) == len(v)


def test_nearest_anchor_sample_distance_no_anchors():
    assert nearest_anchor_sample_distance([0.0, 1.0, 2.0], [], 1.5) >= 10**8


def test_guard_rejects_nearby_add():
    ref = [float(i) for i in range(0, 100)]
    existing = [{"id": "a1", "ref_depth": 10.0, "tgt_depth": 12.0, "refDepth": 10.0, "tgtDepth": 12.0}]
    ops = [{"action": "add", "anchor_id": None, "ref_depth": 11.0, "tgt_depth": 13.0}]
    merged, skipped = merge_anchor_ops(existing, ops, ref_depths=ref, guard_samples=5)
    assert len(merged) == 1
    assert any("skipped add" in s for s in skipped)


def test_guard_allows_far_add():
    ref = [float(i) for i in range(0, 100)]
    existing = [{"id": "a1", "ref_depth": 10.0, "tgt_depth": 12.0, "refDepth": 10.0, "tgtDepth": 12.0}]
    ops = [{"action": "add", "anchor_id": None, "ref_depth": 60.0, "tgt_depth": 62.0}]
    merged, skipped = merge_anchor_ops(existing, ops, ref_depths=ref, guard_samples=5)
    assert len(merged) == 2
    assert skipped == []


def test_merge_never_removes():
    ref = [float(i) for i in range(0, 100)]
    existing = [
        {"id": "a1", "ref_depth": 10.0, "tgt_depth": 12.0, "refDepth": 10.0, "tgtDepth": 12.0},
        {"id": "a2", "ref_depth": 80.0, "tgt_depth": 82.0, "refDepth": 80.0, "tgtDepth": 82.0},
    ]
    ops = [{"action": "remove", "anchor_id": "a1", "ref_depth": 0.0, "tgt_depth": 0.0}]
    merged, skipped = merge_anchor_ops(existing, ops, ref_depths=ref, guard_samples=5)
    assert len(merged) == 2


def test_refine_unknown_skipped():
    ref = [float(i) for i in range(0, 100)]
    existing = [{"id": "a1", "ref_depth": 10.0, "tgt_depth": 12.0, "refDepth": 10.0, "tgtDepth": 12.0}]
    ops = [{"action": "refine", "anchor_id": "nope", "ref_depth": 12.0, "tgt_depth": 14.0}]
    merged, skipped = merge_anchor_ops(existing, ops, ref_depths=ref, guard_samples=5)
    assert merged[0]["refDepth"] == 10.0
    assert any("unknown anchor" in s for s in skipped)


def test_monotonic_guard_accepts_valid_set():
    anchors = [
        {"refDepth": 10.0, "tgtDepth": 12.0},
        {"refDepth": 50.0, "tgtDepth": 54.0},
        {"refDepth": 90.0, "tgtDepth": 96.0},
    ]
    assert anchor_set_monotonic(anchors)


def test_monotonic_guard_rejects_folded_target():
    # ref depths increase, but the third anchor maps *backwards* in target depth
    anchors = [
        {"refDepth": 10.0, "tgtDepth": 12.0},
        {"refDepth": 50.0, "tgtDepth": 54.0},
        {"refDepth": 90.0, "tgtDepth": 30.0},
    ]
    assert not anchor_set_monotonic(anchors)


def test_monotonic_guard_rejects_duplicate_targets():
    anchors = [
        {"refDepth": 10.0, "tgtDepth": 12.0},
        {"refDepth": 50.0, "tgtDepth": 12.0},
    ]
    assert not anchor_set_monotonic(anchors)


def test_merge_rejects_add_that_folds_alignment():
    ref = [float(i) for i in range(0, 100)]
    existing = [
        {"id": "a1", "ref_depth": 10.0, "tgt_depth": 12.0, "refDepth": 10.0, "tgtDepth": 12.0},
    ]
    # 10 >= 12: adding this anchor folds the target sequence backwards.
    ops = [{"action": "add", "ref_depth": 50.0, "tgt_depth": 8.0}]
    with pytest.raises(ValueError, match="fold the alignment"):
        merge_anchor_ops(existing, ops, ref_depths=ref, guard_samples=5)


def test_merge_rejects_refine_that_breaks_monotonicity():
    ref = [float(i) for i in range(0, 100)]
    existing = [
        {"id": "a1", "ref_depth": 10.0, "tgt_depth": 12.0, "refDepth": 10.0, "tgtDepth": 12.0},
        {"id": "a2", "ref_depth": 80.0, "tgt_depth": 82.0, "refDepth": 80.0, "tgtDepth": 82.0},
    ]
    # Refining a2's target below a1's target reverses the mapping.
    ops = [{"action": "refine", "anchor_id": "a2", "ref_depth": 80.0, "tgt_depth": 5.0}]
    with pytest.raises(ValueError, match="fold the alignment"):
        merge_anchor_ops(existing, ops, ref_depths=ref, guard_samples=5)


def _synthetic_pair(n: int = 240, seed: int = 7, shift: float = 4.0):
    """Reference sinusoid; target is the same signal shifted (delayed) by `shift` samples."""
    depths = np.arange(n, dtype=float)
    rng = np.random.default_rng(seed)
    base = np.sin(depths / 12.0) + 0.35 * np.sin(depths / 3.1) + 0.05 * rng.normal(size=n)
    return depths.tolist(), base.tolist(), (depths - shift).tolist(), base.tolist()


def test_alignment_score_perfect_for_correct_shift():
    depths, ref_values, tgt_depths, tgt_values = _synthetic_pair()
    anchors = [{"refDepth": depths[0] + 10.0, "tgtDepth": tgt_depths[0] + 10.0}]
    score = alignment_score(depths, ref_values, tgt_depths, tgt_values, anchors)
    assert score is not None and score > 0.99


def test_alignment_score_lower_for_wrong_shift():
    depths, ref_values, tgt_depths, tgt_values = _synthetic_pair()
    good = [{"refDepth": depths[0] + 10.0, "tgtDepth": tgt_depths[0] + 10.0}]
    bad = [{"refDepth": depths[0] + 10.0, "tgtDepth": tgt_depths[0] + 10.0 + 6.0}]
    good_score = alignment_score(depths, ref_values, tgt_depths, tgt_values, good)
    bad_score = alignment_score(depths, ref_values, tgt_depths, tgt_values, bad)
    assert good_score is not None and bad_score is not None
    assert good_score > bad_score


def test_alignment_score_none_for_invalid_anchors():
    depths, ref_values, tgt_depths, tgt_values = _synthetic_pair()
    assert alignment_score(depths, ref_values, tgt_depths, tgt_values, []) is None
    # duplicate target depth folds the warp -> prepare_anchors raises -> None
    folded = [
        {"refDepth": depths[0] + 10.0, "tgtDepth": tgt_depths[0] + 10.0},
        {"refDepth": depths[100], "tgtDepth": tgt_depths[0] + 10.0},
    ]
    assert alignment_score(depths, ref_values, tgt_depths, tgt_values, folded) is None


def test_render_interval_png_produces_image():
    from petrophysics.depth_align.crop_render import render_interval_png

    depths, ref_values, tgt_depths, tgt_values = _synthetic_pair()
    png = render_interval_png(
        depths, ref_values, tgt_depths, tgt_values,
        ref_from=depths[0], ref_to=depths[-1],
        anchors=[{"refDepth": depths[10], "tgtDepth": tgt_depths[10]}],
    )
    assert isinstance(png, (bytes, bytearray)) and len(png) > 1000
    assert png[:8] == b"\x89PNG\r\n\x1a\n"


def test_render_interval_png_rejects_thin_window():
    from petrophysics.depth_align.crop_render import render_interval_png

    depths, ref_values, tgt_depths, tgt_values = _synthetic_pair()
    with pytest.raises(ValueError, match="fewer than two"):
        render_interval_png(
            depths, ref_values, tgt_depths, tgt_values,
            ref_from=depths[0], ref_to=depths[0],
        )


def test_chunk_bands_tiles_viewport_in_ten_unit_windows():
    from petrophysics.depth_align.crop_render import chunk_bands

    depths = [1000.0 + i * 0.1 for i in range(1000)]  # 1000..1100
    bands = chunk_bands(depths, chunk_units=10.0, visible_from=1000.0, visible_to=1010.0)
    assert bands == [(1000.0, 1010.0)]

    bands = chunk_bands(depths, chunk_units=10.0, visible_from=1000.0, visible_to=1035.0)
    assert bands == [(1000.0, 1010.0), (1010.0, 1020.0), (1020.0, 1030.0), (1030.0, 1035.0)]
    for lo, hi in bands:
        assert hi - lo <= 10.0 + 1e-9


def test_chunk_bands_samples_visible_band_within_width_when_capped():
    from petrophysics.depth_align.crop_render import chunk_bands

    depths = [float(i) for i in range(1000)]  # 0..999, 100 bands at 10 units
    bands = chunk_bands(
        depths,
        chunk_units=10.0,
        visible_from=0.0,
        visible_to=999.0,
        max_chunks=3,
    )
    # Cap hit: the window is sampled, never widened past chunk_units.
    assert bands == [(0.0, 10.0), (330.0, 340.0), (660.0, 670.0)]
    assert all(hi - lo <= 10.0 + 1e-9 for lo, hi in bands)


def test_chunk_bands_prioritises_anchor_bands_when_sampling():
    from petrophysics.depth_align.crop_render import chunk_bands

    depths = [float(i) for i in range(1000)]
    bands = chunk_bands(
        depths,
        chunk_units=10.0,
        visible_from=400.0,
        visible_to=600.0,
        max_chunks=3,
        priority_depths=[420.0, 580.0],
    )
    # Both anchor bands survive the cap; one strided band fills the slot.
    assert bands == [(400.0, 410.0), (420.0, 430.0), (580.0, 590.0)]
    assert all(hi - lo <= 10.0 + 1e-9 for lo, hi in bands)


def test_chunk_bands_strides_anchor_bands_when_they_exceed_cap():
    from petrophysics.depth_align.crop_render import chunk_bands

    depths = [float(i) for i in range(1000)]
    bands = chunk_bands(
        depths,
        chunk_units=10.0,
        visible_from=0.0,
        visible_to=999.0,
        max_chunks=2,
        priority_depths=[100.0, 300.0, 500.0, 700.0],
    )
    # Four anchor bands for two slots: keep a spread, not the first two.
    assert bands == [(100.0, 110.0), (500.0, 510.0)]


def test_chunk_bands_full_range_samples_without_widening():
    from petrophysics.depth_align.crop_render import chunk_bands

    depths = [float(i) for i in range(1000)]  # 100 natural bands exceed the cap
    bands = chunk_bands(depths, chunk_units=10.0)
    # The whole interval is sampled in bounded-width images instead of
    # widening single images past the 1:100 reading scale.
    assert 1 <= len(bands) <= 24
    assert all(hi - lo <= 10.0 + 1e-9 for lo, hi in bands)
    assert bands[0][0] == 0.0
    assert bands[-1][1] <= 999.0


def test_band_count_counts_full_tiling():
    from petrophysics.depth_align.crop_render import band_count

    depths = [float(i) for i in range(1000)]
    assert band_count(depths, chunk_units=10.0) == 100
    assert band_count(depths, chunk_units=10.0, visible_from=400.0, visible_to=600.0) == 20


def test_chunk_bands_rejects_empty_or_inverted():
    from petrophysics.depth_align.crop_render import chunk_bands

    with pytest.raises(ValueError, match="No finite reference depths"):
        chunk_bands([], chunk_units=10.0)
    with pytest.raises(ValueError, match="no reference data"):
        chunk_bands([1.0, 2.0, 3.0], chunk_units=10.0, visible_from=50.0, visible_to=60.0)
    with pytest.raises(ValueError, match="positive"):
        chunk_bands([1.0, 2.0, 3.0], chunk_units=0.0)


def test_payload_rounding_keeps_values_short_and_close():
    import json

    from petrophysics.depth_align.assist import downsample_series
    from services.depth_align_assist import _round3

    depths = [1000.0 + i * 0.1 for i in range(2000)]
    values = [v * 0.123456789 for v in depths]
    d, v = downsample_series(depths, values, 240)
    slim_d, slim_v = _round3(d), _round3(v)
    assert all(abs(a - b) < 1e-3 for a, b in zip(d, slim_d))
    assert all(len(repr(x)) <= 9 for x in slim_d + slim_v)
    full = json.dumps({"depth": d, "value": v})
    slim = json.dumps({"depth": slim_d, "value": slim_v})
    assert len(slim) < len(full) * 0.7


def test_run_structured_forwards_max_tokens(monkeypatch):
    import services.local_assist as la

    seen: dict = {}

    class FakeAgent:
        def __init__(self, *args, **kwargs):
            pass

        async def run(self, prompt, **kwargs):
            seen.update(kwargs)

            class R:
                output = "ok"

            return R()

    monkeypatch.setattr(la, "ensure_local_server", lambda profile: {"started": False})
    monkeypatch.setattr(la, "build_model", lambda profile: object())
    monkeypatch.setattr(la, "Agent", FakeAgent)
    out = asyncio.get_event_loop().run_until_complete(
        la.run_structured({"provider_kind": "llama_cpp"}, "sys", "hi", type("O", (), {}), max_tokens=2048)
    )
    assert out == "ok"
    assert seen["model_settings"]["max_tokens"] == 2048


def test_run_structured_vision_forwards_images_and_budget(monkeypatch):
    import services.local_assist as la

    seen: dict = {}

    class FakeAgent:
        def __init__(self, *args, **kwargs):
            pass

        async def run(self, content, **kwargs):
            seen["parts"] = len(content)
            seen.update(kwargs)

            class R:
                output = "ok"

            return R()

    monkeypatch.setattr(la, "ensure_local_server", lambda profile: {"started": False})
    monkeypatch.setattr(la, "build_model", lambda profile: object())
    monkeypatch.setattr(la, "Agent", FakeAgent)
    out = asyncio.get_event_loop().run_until_complete(
        la.run_structured_vision(
            {"provider_kind": "llama_cpp"}, "sys", "hi", [b"png"], type("O", (), {}), max_tokens=1200
        )
    )
    assert out == "ok"
    assert seen["parts"] == 2  # text prompt + one image
    assert seen["model_settings"]["max_tokens"] == 1200


def test_run_settings_rejects_non_positive():
    import services.local_assist as la

    assert la._run_settings(None) is None
    with pytest.raises(ValueError, match="positive"):
        la._run_settings(0)


def test_run_settings_disables_thinking_for_llama_cpp():
    import services.local_assist as la

    settings = la._run_settings(1200, {"provider_kind": "llama_cpp"})
    assert settings["max_tokens"] == 1200
    assert settings["extra_body"] == {"chat_template_kwargs": {"enable_thinking": False}}

    other = la._run_settings(1200, {"provider_kind": "openai_compatible"})
    assert other["max_tokens"] == 1200
    assert "extra_body" not in other


def test_vision_path_uses_trimmed_series_and_chunk_budget(monkeypatch):
    import json

    import services.depth_align_assist as am

    def _series(_conn, _cid):
        n = 2000
        depth = [1000.0 + i * 0.1 for i in range(n)]
        base = [float(__import__("math").sin(d / 1.5)) for d in depth]
        return {"well_id": "w1", "curve_name": "GR", "unit": "gAPI", "depths": depth, "values": base}

    calls: list = []

    async def _fake_vision(profile, system, prompt, images, output_type, max_tokens=None, **kwargs):
        calls.append({"max_tokens": max_tokens, "prompt": prompt, "images": len(images)})

        class R:
            operations = []
            summary = "none"

        return R()

    monkeypatch.setattr(am, "load_curve_series", _series)
    monkeypatch.setattr(am, "run_structured_vision", _fake_vision)
    anchors = [
        {"id": "a1", "refDepth": 1001.0, "tgtDepth": 1001.6},
        {"id": "a2", "refDepth": 1005.0, "tgtDepth": 1005.6},
    ]
    result = asyncio.get_event_loop().run_until_complete(
        am.suggest_anchors(
            object(), "r", "t", anchors, vision=True,
            interval={"from": 1000.0, "to": 1010.0}, chunk_units=10.0,
        )
    )
    assert result["chunks"] == 1
    assert len(calls) == 1
    assert calls[0]["max_tokens"] == 2400
    assert calls[0]["images"] == 1
    payload, _ = json.JSONDecoder().raw_decode(calls[0]["prompt"])
    assert len(payload["reference"]["depth"]) <= 120
    assert len(payload["target"]["depth"]) <= 120
    assert len(json.dumps(payload)) < 12000


def _flat_series(_conn, _cid):
    depth = [float(i) for i in range(1000)]  # 0..999
    return {"well_id": "w1", "curve_name": "GR", "unit": "gAPI", "depths": depth, "values": depth}


def test_vision_chunk_failure_does_not_sink_the_pass(monkeypatch):
    import services.depth_align_assist as am

    calls = {"n": 0}

    async def _flaky(profile, system, prompt, images, output_type, max_tokens=None, **kwargs):
        calls["n"] += 1
        if calls["n"] == 1:
            raise RuntimeError("chunk one failed")

        class R:
            operations = []
            summary = "done"

        return R()

    def _series(_conn, _cid):
        depth = [1000.0 + i * 0.1 for i in range(200)]  # 1000..1019.9
        return {"well_id": "w1", "curve_name": "GR", "unit": "gAPI", "depths": depth, "values": depth}

    monkeypatch.setattr(am, "load_curve_series", _series)
    monkeypatch.setattr(am, "run_structured_vision", _flaky)
    anchors = [{"id": "a1", "refDepth": 1000.0, "tgtDepth": 1000.6}]
    result = asyncio.get_event_loop().run_until_complete(
        am.suggest_anchors(
            object(), "r", "t", anchors, vision=True,
            interval={"from": 1000.0, "to": 1020.0}, chunk_units=10.0, max_chunks=2,
        )
    )
    assert result["chunks"] == 1
    assert "1 chunk(s) failed" in result["summary"]


def test_vision_all_chunks_failed_surfaces_model_error(monkeypatch):
    import services.depth_align_assist as am

    async def _boom(*_args, **_kwargs):
        raise ConnectionError("connection refused by llama-server")

    monkeypatch.setattr(am, "load_curve_series", _flat_series)
    monkeypatch.setattr(am, "run_structured_vision", _boom)
    anchors = [{"id": "a1", "refDepth": 100.0, "tgtDepth": 100.6}]
    with pytest.raises(RuntimeError, match=r"Local model request failed.*connection refused"):
        asyncio.get_event_loop().run_until_complete(
            am.suggest_anchors(
                object(), "r", "t", anchors, vision=True,
                interval={"from": 100.0, "to": 110.0},
            )
        )


def test_vision_path_reports_sampled_bands(monkeypatch):
    import services.depth_align_assist as am

    async def _ok(profile, system, prompt, images, output_type, max_tokens=None, **kwargs):
        class R:
            operations = []
            summary = "ok"

        return R()

    monkeypatch.setattr(am, "load_curve_series", _flat_series)
    monkeypatch.setattr(am, "run_structured_vision", _ok)
    anchors = [{"id": "a1", "refDepth": 400.0, "tgtDepth": 400.6}]
    result = asyncio.get_event_loop().run_until_complete(
        am.suggest_anchors(object(), "r", "t", anchors, vision=True, chunk_units=10.0, max_chunks=3)
    )
    assert result["chunks"] == 3
    assert "sampled 3 of 100 bands" in result["summary"]


def test_text_path_uses_capped_budget(monkeypatch):
    import services.depth_align_assist as am

    def _series(_conn, _cid):
        depth = [1000.0 + i * 0.5 for i in range(400)]
        return {"well_id": "w1", "curve_name": "GR", "unit": "gAPI", "depths": depth, "values": depth}

    captured: dict = {}

    async def _fake_text(profile, system, prompt, output_type, max_tokens=None, **kwargs):
        captured["max_tokens"] = max_tokens

        class R:
            operations = []
            summary = "none"

        return R()

    monkeypatch.setattr(am, "load_curve_series", _series)
    monkeypatch.setattr(am, "run_structured", _fake_text)
    anchors = [{"id": "a1", "refDepth": 1001.0, "tgtDepth": 1001.6}]
    asyncio.get_event_loop().run_until_complete(am.suggest_anchors(object(), "r", "t", anchors))
    assert captured["max_tokens"] == 2048


def test_model_failure_surfaces_with_message_not_sanitized(monkeypatch):
    """A dead llama-server must reach the toolbar as 503 detail, not generic 500."""
    import services.depth_align_assist as assist_mod

    def _series(_conn, _cid):
        return {
            "well_id": "w1", "curve_name": "GR", "unit": "gAPI",
            "depths": [float(i) for i in range(100)],
            "values": [float(i) for i in range(100)],
        }

    async def _boom(*_args, **_kwargs):
        raise ConnectionError("connection refused by llama-server")

    monkeypatch.setattr(assist_mod, "load_curve_series", _series)
    monkeypatch.setattr(assist_mod, "run_structured", _boom)
    with pytest.raises(RuntimeError, match=r"Local model request failed.*connection refused"):
        asyncio.get_event_loop().run_until_complete(
            assist_mod.suggest_anchors(object(), "ref", "tgt", [])
        )
