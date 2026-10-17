"""Agentic assist for depth alignment.

Deterministic inputs (curve series + existing anchors) are prepared here and sent
to the local model as a structured-output request. The model may refine existing
anchors or propose new ones; proposals are merged through a deterministic
proximity guard so near-duplicate tie points are never introduced.
"""
from __future__ import annotations

import json
import logging
from typing import Any, Optional

from pydantic import BaseModel, Field

from petrophysics.depth_align.assist import (
    alignment_score,
    downsample_series,
    merge_anchor_ops,
    nearest_anchor_sample_distance,
)
from services.depth_align import load_curve_series
from services.local_assist import resolve_profile, run_structured, run_structured_vision

logger = logging.getLogger(__name__)

GUARD_SAMPLES_DEFAULT = 30
MAX_POINTS_DEFAULT = 240
# Vision chunks carry an image alongside the numbers, so the series is
# downsampled harder: the pixels hold the detail, the numbers anchor it.
# One chunk image is never wider than VISION_CHUNK_UNITS_DEFAULT (2.5 in at
# the 1:100 render scale) and assist calls run with thinking disabled
# (services/local_assist.py sends llama.cpp's enable_thinking=false), so the
# completion budget is only JSON-sized: the old failure mode was a model that
# burned every completion token mid-thought and never emitted JSON (server
# log: eval time pinned at max_tokens, n_tokens 6600/8192). The recommended
# llama-server profile is not 8k-bound anymore (-c 32768); prompt + image +
# answer stays a few thousand tokens.
VISION_MAX_POINTS_DEFAULT = 120
TEXT_MAX_TOKENS_DEFAULT = 2048
VISION_MAX_TOKENS_DEFAULT = 2400
MAX_CHUNKS_DEFAULT = 8
VISION_CHUNK_UNITS_DEFAULT = 25.0


class AnchorOp(BaseModel):
    action: str = Field(pattern="^(refine|add)$")
    anchor_id: Optional[str] = None
    ref_depth: float
    tgt_depth: float
    reason: str = ""


class AssistResult(BaseModel):
    operations: list[AnchorOp] = Field(default_factory=list)
    summary: str = ""


_SYSTEM_PROMPT = """You are an assistant for well-log depth alignment.

You receive a reference log and a target log (downsampled numeric series) plus
the current tie-point anchors. You may:
- refine an existing anchor's ref_depth/tgt_depth (small, well-justified nudges), or
- add a new anchor ONLY in a depth region that has no anchor nearby.

Rules:
- Never remove anchors.
- Add a new anchor only where there is no existing anchor within the provided guard sample distance.
- Prefer stable, high-contrast features (peaks/troughs) that match between the two logs.
- Keep shifts physically plausible (bounded by the curve data).
- Keep reasoning brief; the final answer must be only the JSON object matching the schema.
"""


_VISION_PROMPT_ADDON = """

Two side-by-side panel images of the SAME depth interval are attached:
- left panel: the reference log over the reference depth band [R0, R1].
- right panel: the target log over raw target depths (its own axis, roughly
  offset from the reference band by the current median anchor shift).

Use the images to sharpen your judgment about WHERE features sit and how the
interval appears stretched/compressed; combine that perception with the
numeric series in the JSON payload. Purple dotted marks show existing anchors
(their ref depths on the left panel, tgt depths on the right panel).
"""


def _round3(values) -> list[float]:
    """3-decimal rounding for model payloads.

    Full float reprs (~17 significant digits) cost ~2x the tokens per
    number; millifoot precision is plenty for anchor placement.
    """
    return [round(float(x), 3) for x in values]


async def suggest_anchors(
    conn: Any,
    reference_curve_id: str,
    target_curve_id: str,
    anchors: list[dict[str, Any]],
    *,
    profile_id: Optional[str] = None,
    guard_samples: int = GUARD_SAMPLES_DEFAULT,
    max_points: int = MAX_POINTS_DEFAULT,
    vision: bool = False,
    interval: Optional[dict[str, float]] = None,
    chunk_units: float = VISION_CHUNK_UNITS_DEFAULT,
    max_chunks: int = MAX_CHUNKS_DEFAULT,
    vision_max_points: int = VISION_MAX_POINTS_DEFAULT,
    max_tokens: int | None = None,
) -> dict[str, Any]:
    reference = load_curve_series(conn, reference_curve_id)
    target = load_curve_series(conn, target_curve_id)
    if reference["well_id"] != target["well_id"]:
        raise ValueError("Reference and target curves must belong to the same well.")

    ref_depths = [float(x) for x in reference["depths"].tolist()] if hasattr(reference["depths"], "tolist") else [float(x) for x in reference["depths"]]
    ref_values = [float(x) for x in reference["values"].tolist()] if hasattr(reference["values"], "tolist") else [float(x) for x in reference["values"]]
    tgt_depths = [float(x) for x in target["depths"].tolist()] if hasattr(target["depths"], "tolist") else [float(x) for x in target["depths"]]
    tgt_values = [float(x) for x in target["values"].tolist()] if hasattr(target["values"], "tolist") else [float(x) for x in target["values"]]

    ds_ref_d, ds_ref_v = downsample_series(ref_depths, ref_values, max_points)
    ds_tgt_d, ds_tgt_v = downsample_series(tgt_depths, tgt_values, max_points)
    if vision and vision_max_points < max_points:
        # The image carries the detail in vision mode; the numbers only anchor it.
        ds_ref_d, ds_ref_v = downsample_series(ref_depths, ref_values, vision_max_points)
        ds_tgt_d, ds_tgt_v = downsample_series(tgt_depths, tgt_values, vision_max_points)

    profile = resolve_profile(profile_id)
    model_name = (profile or {}).get("model") or "default"

    # Normalise incoming anchors to a common shape for the guard and the model.
    norm_anchors: list[dict[str, Any]] = []
    for a in anchors or []:
        norm_anchors.append({
            "id": a.get("id"),
            "ref_depth": float(a.get("refDepth", a.get("ref_depth"))),
            "tgt_depth": float(a.get("tgtDepth", a.get("tgt_depth"))),
        })

    user_prompt = json.dumps({
        "guard_samples": guard_samples,
        "existing_anchors": norm_anchors,
        "reference": {"depth": _round3(ds_ref_d), "value": _round3(ds_ref_v)},
        "target": {"depth": _round3(ds_tgt_d), "value": _round3(ds_tgt_v)},
        "curve_meta": {
            "reference_curve": reference["curve_name"],
            "target_curve": target["curve_name"],
            "reference_unit": reference["unit"],
            "target_unit": target["unit"],
        },
    })

    ops: list[dict[str, Any]] = []
    chunks_used = 0
    failures: list[Exception] = []
    total_bands = 0
    try:
        if vision:
            from petrophysics.depth_align.crop_render import (
                band_count,
                chunk_bands,
                render_interval_png,
            )

            interval_from = interval.get("from") if interval else None
            interval_to = interval.get("to") if interval else None
            bands = chunk_bands(
                ref_depths,
                chunk_units=chunk_units,
                visible_from=interval_from,
                visible_to=interval_to,
                max_chunks=max_chunks,
                priority_depths=[a["ref_depth"] for a in norm_anchors],
            )
            if bands == []:
                raise ValueError("The vision interval contains no reference data.")
            total_bands = band_count(
                ref_depths,
                chunk_units=chunk_units,
                visible_from=interval_from,
                visible_to=interval_to,
            )
            # Chunks share the system prompt and the numeric-series context but
            # each gets only its own band rendered, so the model judges one
            # 1:100 panel pair per call. Ops accumulate; the guarded merge runs
            # once over the union afterwards.
            for band_lo, band_hi in bands:
                try:
                    png = render_interval_png(
                        ref_depths, ref_values, tgt_depths, tgt_values,
                        ref_from=band_lo, ref_to=band_hi, anchors=norm_anchors,
                    )
                except ValueError:
                    # A band with no usable samples (gap) is skipped, not fatal.
                    continue
                chunk_prompt = (
                    user_prompt
                    + _VISION_PROMPT_ADDON.replace("[R0, R1]", f"[{band_lo}, {band_hi}]")
                    + "\n\nCHUNK INSTRUCTION: Propose anchors ONLY inside this "
                    "band; both depths you propose must lie within it."
                )
                try:
                    assist_result = await run_structured_vision(
                        profile, _SYSTEM_PROMPT, chunk_prompt, [png], AssistResult,
                        max_tokens=max_tokens if max_tokens is not None else VISION_MAX_TOKENS_DEFAULT,
                    )
                except Exception as exc:
                    # One bad chunk (model timeout, answer that never parsed
                    # after retries) must not sink the whole pass: the
                    # remaining chunks still refine/add anchors.
                    failures.append(exc)
                    continue
                ops.extend(op.model_dump() for op in assist_result.operations)
                chunks_used += 1
            if chunks_used == 0:
                if failures:
                    raise RuntimeError(f"Local model request failed ({model_name}): {failures[0]}")
                raise ValueError("No chunk of the vision interval had usable samples.")
        else:
            assist_result = await run_structured(
                profile,
                _SYSTEM_PROMPT,
                user_prompt,
                AssistResult,
                max_tokens=max_tokens if max_tokens is not None else TEXT_MAX_TOKENS_DEFAULT,
            )
            ops = [op.model_dump() for op in assist_result.operations]
    except (ValueError, RuntimeError):
        raise
    except Exception as exc:
        # Model-server failures (connection refused, text-only profile
        # rejecting image input, llama-server 4xx/5xx) must reach the
        # toolbar status with their message, not a sanitized 500.
        # The route maps RuntimeError -> 503 with detail preserved.
        raise RuntimeError(f"Local model request failed ({model_name}): {exc}") from exc

    score_before = alignment_score(ref_depths, ref_values, tgt_depths, tgt_values, norm_anchors)

    # merge ops; note frontend anchors use refDepth/tgtDepth but backend stores backend-style keys
    # We return backend-style keys here; frontend normalises.
    merged, skipped = merge_anchor_ops(
        [{"id": a["id"], "ref_depth": a["ref_depth"], "tgt_depth": a["tgt_depth"],
          "refDepth": a["ref_depth"], "tgtDepth": a["tgt_depth"]} for a in norm_anchors],
        [{"action": o["action"], "anchor_id": o["anchor_id"],
          "ref_depth": o["ref_depth"], "tgt_depth": o["tgt_depth"]} for o in ops],
        ref_depths=ref_depths,
        guard_samples=guard_samples,
    )

    # Return canonical frontend-style anchors (refDepth/tgtDepth) to match UI expectations.
    out_anchors = []
    for a in merged:
        out_anchors.append({
            "id": a.get("id"),
            "refDepth": float(a.get("refDepth", a.get("ref_depth"))),
            "tgtDepth": float(a.get("tgtDepth", a.get("tgt_depth"))),
        })

    score_after = alignment_score(ref_depths, ref_values, tgt_depths, tgt_values, out_anchors)

    summary = "Assisted anchors updated."
    if vision:
        summary = f"Vision assist over {chunks_used} chunk(s): " + (assist_result.summary or "anchors updated.")
        if failures:
            summary += f" · {len(failures)} chunk(s) failed"
        if total_bands > len(bands):
            summary += (
                f" · sampled {len(bands)} of {total_bands} bands "
                "(anchor bands first; zoom in for full coverage)"
            )
    return {
        "anchors": out_anchors,
        "summary": summary,
        "skipped": skipped,
        "model": model_name,
        "score_before": score_before,
        "score_after": score_after,
        "chunks": chunks_used if vision else None,
    }
