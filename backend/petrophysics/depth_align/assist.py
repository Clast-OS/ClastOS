from __future__ import annotations

import math
from typing import Any, Iterable, Sequence

import numpy as np


def downsample_series(depths, values, max_points=240):
    n = min(len(depths), len(values))
    if n == 0 or max_points <= 0 or n <= max_points:
        return [float(x) for x in depths[:n]], [float(x) for x in values[:n]]
    count = max(2, min(n, max_points))
    idx = sorted({min(n - 1, int(round(i * (n - 1) / (count - 1)))) for i in range(count)})
    return [float(depths[i]) for i in idx], [float(values[i]) for i in idx]


def nearest_anchor_sample_distance(ref_depths, anchors, candidate_ref_depth):
    anchors_list = list(anchors or [])
    if not anchors_list or not ref_depths:
        return 10 ** 9
    cand_idx = min(range(len(ref_depths)), key=lambda i: abs(float(ref_depths[i]) - float(candidate_ref_depth)))
    best = 10 ** 9
    for a in anchors_list:
        try:
            anchor_ref = float(a.get("ref_depth", a.get("refDepth")))
        except (KeyError, TypeError, ValueError):
            continue
        anc_idx = min(range(len(ref_depths)), key=lambda i: abs(float(ref_depths[i]) - anchor_ref))
        best = min(best, abs(anc_idx - cand_idx))
    return int(best)


def anchor_set_monotonic(anchors: Iterable[dict[str, Any]]) -> bool:
    """True when the anchor set can warp without folding back on itself.

    ``prepare_anchors`` sorts tie points by reference depth and then requires
    strictly increasing ref and tgt depths; a single out-of-order pair breaks
    the whole save. This mirrors that check without its exceptions.
    """
    pairs = []
    for a in anchors or []:
        try:
            ref = float(a.get("refDepth", a.get("ref_depth")))
            tgt = float(a.get("tgtDepth", a.get("tgt_depth")))
        except (KeyError, TypeError, ValueError):
            return False
        if not (math.isfinite(ref) and math.isfinite(tgt)):
            return False
        pairs.append((ref, tgt))
    if not pairs:
        return False
    order = sorted(range(len(pairs)), key=lambda i: (pairs[i][0], pairs[i][1]))
    ordered_refs = [pairs[i][0] for i in order]
    ordered_tgts = [pairs[i][1] for i in order]
    for seq in (ordered_refs, ordered_tgts):
        if any(seq[i] >= seq[i + 1] for i in range(len(seq) - 1)):
            return False
    return True


def alignment_score(ref_depths, ref_values, tgt_depths, tgt_values, anchors):
    """Deterministic referee: Pearson correlation of the warped target with the reference.

    Uses the same piecewise-linear warp the save path uses
    (``petrophysics.depth_align.warp.warp_to_reference``) over overlapping,
    finite samples only. Returns ``None`` when there is nothing comparable
    (no anchors, not enough target samples, or no overlapping finite pairs).
    """
    from .warp import prepare_anchors, warp_to_reference

    ref = np.asarray(ref_values, dtype=float)
    tgt_d = np.asarray(tgt_depths, dtype=float)
    tgt_v = np.asarray(tgt_values, dtype=float)
    pairs = [
        (float(a.get("refDepth", a.get("ref_depth"))), float(a.get("tgtDepth", a.get("tgt_depth"))))
        for a in anchors or []
        if a.get("refDepth", a.get("ref_depth")) is not None and a.get("tgtDepth", a.get("tgt_depth")) is not None
    ]
    if len(pairs) < 1 or tgt_d.size < 2:
        return None
    try:
        prepared = prepare_anchors(pairs)
    except ValueError:
        return None
    ref_depths_arr = np.asarray(ref_depths, dtype=float)
    warped = warp_to_reference(ref_depths_arr, tgt_d, tgt_v, prepared)
    mask = np.isfinite(warped) & np.isfinite(ref)
    if int(mask.sum()) < 8:
        return None
    a = ref[mask] - ref[mask].mean()
    b = warped[mask] - warped[mask].mean()
    denom = float(np.sqrt((a * a).sum() * (b * b).sum()))
    if denom <= 0.0:
        return None
    return float((a * b).sum() / denom)


def merge_anchor_ops(existing, operations, *, ref_depths, guard_samples):
    existing_by_id = {str(a.get("id")): a for a in existing if a.get("id") is not None}
    result = [dict(a) for a in existing]
    skipped = []
    added_this_pass = []

    for op in operations or []:
        action = str(op.get("action", "")).lower().strip()
        try:
            ref_depth = float(op["ref_depth"])
            tgt_depth = float(op["tgt_depth"])
        except (KeyError, TypeError, ValueError):
            skipped.append("skipped malformed operation (non-numeric depths)")
            continue
        if not (math.isfinite(ref_depth) and math.isfinite(tgt_depth)):
            skipped.append("skipped operation with non-finite depths")
            continue

        if action == "refine":
            aid = op.get("anchor_id")
            if aid is None or str(aid) not in existing_by_id:
                skipped.append("skipped refine for unknown anchor {!r}".format(aid))
                continue
            for item in result:
                if str(item.get("id")) == str(aid):
                    item["refDepth"] = ref_depth
                    item["tgtDepth"] = tgt_depth
                    item["ref_depth"] = ref_depth
                    item["tgt_depth"] = tgt_depth
            continue

        if action == "add":
            guard_existing = []
            for a in result:
                rd = a.get("refDepth", a.get("ref_depth"))
                gd = a.get("tgtDepth", a.get("tgt_depth"))
                guard_existing.append({"ref_depth": rd, "tgt_depth": gd, "id": a.get("id")})
            dist = nearest_anchor_sample_distance(ref_depths, guard_existing, ref_depth)
            if dist < guard_samples:
                skipped.append(
                    "skipped add at ref={} (within {} samples of existing anchor; guard={})".format(
                        ref_depth, dist, guard_samples
                    )
                )
                continue
            new_anchor = {
                "id": op.get("anchor_id") or "assist-{}".format(len(result)),
                "refDepth": ref_depth,
                "tgtDepth": tgt_depth,
                "ref_depth": ref_depth,
                "tgt_depth": tgt_depth,
            }
            result.append(new_anchor)
            added_this_pass.append(new_anchor)
            continue

        skipped.append("skipped operation with unknown action {!r}".format(action))

    def _rd(a):
        return float(a.get("refDepth", a.get("ref_depth", 0.0)))

    result.sort(key=_rd)
    if not anchor_set_monotonic(result):
        raise ValueError(
            "Refined anchors would fold the alignment (tie points must stay "
            "strictly increasing in both depth tracks). No changes applied."
        )
    return result, skipped
