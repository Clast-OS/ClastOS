"""Phase 5 VLM probe (go/no-go gate).

Measures whether the VLM earns its place.  Returns a dict of metrics and a
recommendation.  Writes a markdown report when ``report_path`` is given.
"""

from __future__ import annotations

from typing import Any, Dict, List, Optional

from .schema import safe_parse
from .vlm_client import VLMClient


def run_probe(client: VLMClient, samples: List[dict], report_path: Optional[str] = None) -> Dict[str, Any]:
    """Run the VLM on a list of samples.

    Each sample: {"image": bytes, "prompt": str, "expected_direction": "up"|"down"|None,
                  "expected_verdict": str (optional)}.
    """
    n = len(samples)
    json_valid = 0
    dir_correct = 0
    dir_total = 0
    fp = 0  # false positives on "good" windows
    latencies: List[float] = []
    import time

    for s in samples:
        t0 = time.time()
        raw = client.infer([s["image"]], s["prompt"])
        latencies.append(time.time() - t0)
        parsed = safe_parse(raw) if raw is not None else None
        if parsed is not None:
            json_valid += 1
        # direction accuracy on misaligned samples
        exp_dir = s.get("expected_direction")
        if exp_dir is not None:
            dir_total += 1
            if parsed is not None and parsed.edits:
                got = parsed.edits[0].direction
                if got == exp_dir:
                    dir_correct += 1
        # false positive: expected good window but VLM proposes edits
        if s.get("expected_verdict") == "good":
            if parsed is not None and len(parsed.edits) > 0:
                fp += 1

    dir_acc = (dir_correct / dir_total) if dir_total else 0.0
    json_rate = (json_valid / n) if n else 0.0
    fp_rate = (fp / max(1, sum(1 for s in samples if s.get("expected_verdict") == "good")))
    avg_latency = (sum(latencies) / len(latencies)) if latencies else 0.0

    # decision rule
    if dir_acc >= 0.8 and fp_rate < 0.2:
        recommendation = "vlm_edits"
    else:
        recommendation = "triage_only"

    result = {
        "n_samples": n,
        "direction_accuracy": dir_acc,
        "json_validity_rate": json_rate,
        "false_positive_rate": fp_rate,
        "avg_latency_s": avg_latency,
        "recommendation": recommendation,
    }

    if report_path:
        lines = ["# VLM Probe Report", "", f"- samples: {n}",
                 f"- direction accuracy: {dir_acc:.3f}",
                 f"- JSON validity: {json_rate:.3f}",
                 f"- false positive rate: {fp_rate:.3f}",
                 f"- avg latency: {avg_latency:.3f}s",
                 f"- recommendation: **{recommendation}**", ""]
        try:
            with open(report_path, "w") as f:
                f.write("\n".join(lines))
        except OSError:
            pass
    return result
