from __future__ import annotations

from collections import defaultdict
from typing import Any

import numpy as np

DEFAULT_OUTLIER_SIGMAS = 4.0
DEFAULT_MAD_THRESHOLD = 3.5
DEFAULT_IQR_FENCES = 1.5
DEFAULT_DEPTH_GAP_FACTOR = 5.0
OUTLIER_METHODS = ("zscore", "mad", "iqr")
OUTLIER_METHOD_LABELS = {"zscore": "sigma", "mad": "MAD", "iqr": "IQR fences"}
MIN_ROLLING_WINDOW = 3
MIN_ROLLING_SAMPLES = 5
# Level 1 (well-level) split: hold 1–2 clean wells out as blind, and reject
# wells whose curves carry spikes or too little valid coverage to train on.
# The rejection bar is user-settable (maxWellOutlierFraction, default 1):
# 0 rejects on any flagged sample, >= 1 disables well rejection entirely
# (sparse spikes are still masked at Level 2 either way). The default keeps
# rejection off so a quick run never loses wells silently; set it below 1
# (e.g. 0.1) to reject contaminated wells.
DEFAULT_MAX_WELL_OUTLIER_FRACTION = 1
DEFAULT_BLIND_WELL_COUNT = 1
MAX_BLIND_WELL_COUNT = 2
# A well is "low coverage" when less than this share of its samples are valid.
MIN_WELL_COVERAGE_FRACTION = 0.5
# Caps for the visual QC payload: enough to plot flags and coverage bars
# without shipping whole curves inside the report.
MAX_OUTLIER_DEPTHS = 50
MAX_VALID_INTERVALS = 100


def audit_scope(conn, scope: dict[str, Any], config: dict[str, Any]) -> dict[str, Any]:
    """Per-curve QC report over the scope: missing samples, depth gaps, outliers,
    constant curves, and per-requirement well coverage. Pure report; never mutates data."""
    resolved = scope.get("resolved") or []
    if not resolved:
        raise ValueError("QC Audit requires a Scope Oracle output with resolved curves.")
    sigma = _positive_number(config.get("outlierSigmas"), DEFAULT_OUTLIER_SIGMAS)
    gap_factor = _positive_number(config.get("depthGapFactor"), DEFAULT_DEPTH_GAP_FACTOR)
    method = _outlier_method(config)
    # Each method has its own threshold scale: z-score sigmas, MAD multiples
    # (modified z-score convention 3.5), IQR fence widths (Tukey convention
    # 1.5). One shared k would mistune two of the three.
    threshold = _method_threshold(config, method, sigma)
    window = _rolling_window(config)
    check_ranges = _plausible_range_enabled(config)
    groups = _group_rows(resolved)
    curves: list[dict[str, Any]] = []
    wells: set[str] = set()
    for (well_id, dataset_id), rows in sorted(groups.items()):
        for row in rows:
            curves.append(_curve_report(conn, row, well_id, dataset_id, threshold, gap_factor, method, window, check_ranges))
            wells.add(well_id)
    coverage = _feature_coverage(groups, scope.get("requirements") or [], len(wells))
    issues = _issues(curves, coverage, threshold, gap_factor, method)
    split_plan = build_split_plan(scope, curves, config)
    train_limits = _train_only_limits(conn, curves, split_plan, threshold, gap_factor, method, window, check_ranges)
    return {
        "status": "warning" if issues else "ok",
        "curve_count": len(curves),
        "well_count": len(wells),
        "curves": curves,
        "wells": _well_flags(curves),
        "feature_coverage": coverage,
        "issues": issues,
        "split_plan": split_plan,
        "train_limits": train_limits,
        "thresholds": {
            "outlier_sigmas": sigma,
            "outlier_threshold": threshold,
            "depth_gap_factor": gap_factor,
            "outlier_method": method,
            "rolling_window": window,
            "max_well_outlier_fraction": _max_outlier_fraction(config),
        },
    }


def _train_only_limits(
    conn, curves: list[dict[str, Any]], split_plan: dict[str, Any], threshold: float,
    gap_factor: float, method: str, window: int, check_ranges: bool,
) -> dict[str, Any]:
    """Leakage guard: the statistical limits that downstream table builds and
    benchmarks must honor, computed exclusively over train wells. Blind and
    excluded wells never influence these numbers."""
    del conn  # limits come from the published curve reports, not fresh reads
    train_names = {str(name).lower() for name in split_plan.get("train_wells") or []}
    limit_curves = [
        {
            "well_id": str(curve.get("well_id") or ""),
            "well_name": str(curve.get("well_name") or ""),
            "curve_name": str(curve.get("curve_name") or ""),
            "measurement": str(curve.get("measurement") or ""),
            "stats": dict(curve.get("stats") or {}),
        }
        for curve in curves
        if str(curve.get("well_name") or "").lower() in train_names
    ]
    return {
        "well_names": sorted({str(curve.get("well_name") or "") for curve in limit_curves}),
        "outlier_threshold": threshold,
        "outlier_method": method,
        "depth_gap_factor": gap_factor,
        "rolling_window": window,
        "plausible_range": check_ranges,
        "curves": limit_curves,
    }


def build_split_plan(
    scope: dict[str, Any], curves: list[dict[str, Any]], config: dict[str, Any]
) -> dict[str, Any]:
    """Level 1 + Level 2 split over the audited curves.

    Level 1 picks blind wells: wells without outlier/spike flags and with
    enough valid coverage are candidates; 1-2 of them are held out so the
    regressor can score honestly on whole wells it never saw. Wells with
    spikes or low coverage are rejected outright (excluded from both sides).

    Level 2 builds a sample mask: explicit per-curve exclude_depths lists from
    the outlier/out-of-range flags. The mask ships in the plan and is applied
    during the table build downstream — nothing is dropped silently here.

    Pure function over the audit output; it never mutates the scope.
    """
    well_count = int(config.get("blindWellCount") or DEFAULT_BLIND_WELL_COUNT)
    well_count = max(1, min(well_count, MAX_BLIND_WELL_COUNT))
    max_share = _max_outlier_fraction(config)
    well_flags = _well_flags(curves)
    excluded: list[dict[str, Any]] = []
    candidates: list[dict[str, Any]] = []
    for entry in well_flags:
        curves_for_well = [c for c in curves if str(c.get("well_id")) == entry["well_id"]]
        samples = sum(int(c.get("sample_count") or 0) for c in curves_for_well) or 1
        flagged = entry["outlier_count"] + entry["out_of_range_count"] + entry["missing_count"]
        spike_share = (entry["outlier_count"] + entry["out_of_range_count"]) / samples
        reasons: list[str] = []
        # Sparse spikes stay in the well: Level 2 masks those exact depths.
        # Only a contaminated well (spikes across a large share of samples)
        # is rejected outright. None of this applies when the user disables
        # well rejection (max share >= 1): every well stays a candidate.
        if max_share is not None:
            if spike_share > max_share:
                reasons.append("spikes")
            if flagged / samples > max_share or (
                "missing_samples" in entry["flags"]
                and sum(int(c.get("valid_count") or 0) for c in curves_for_well) / samples < MIN_WELL_COVERAGE_FRACTION
            ):
                if "low_coverage" not in reasons:
                    reasons.append("low_coverage")
        if reasons:
            excluded.append({"well_id": entry["well_id"], "well_name": entry["well_name"], "reasons": reasons})
        else:
            candidates.append({"well_id": entry["well_id"], "well_name": entry["well_name"]})
    # Hold out whole clean wells (stable order): they stay in the scope so
    # Predict can still score them, but Train and Benchmark must never fit on
    # them. Rejected (spiked / low-coverage) wells leave both sides entirely.
    if len(candidates) > well_count:
        blind = candidates[-well_count:]
        train = candidates[:-well_count]
        status = "ok"
    else:
        # Not enough clean wells for an honest blind split: keep every clean
        # well in train rather than starving the fit, and record the gap.
        blind = []
        train = candidates
        status = "no_blind_wells"
    masked_intervals = _masked_intervals(curves)
    plan = {
        "train_wells": [well["well_name"] for well in train],
        "blind_wells": [well["well_name"] for well in blind],
        "excluded": excluded,
        "masked_intervals": masked_intervals,
        "blind_well_count_requested": well_count,
        "status": status,
    }
    plan["plan_id"] = _plan_id(plan)
    return plan


def _plan_id(plan: dict[str, Any]) -> str:
    """Stable content hash so downstream model lineage can cite the exact split."""
    import hashlib
    import json

    payload = json.dumps(
        {key: plan[key] for key in ("train_wells", "blind_wells", "excluded", "masked_intervals")},
        sort_keys=True,
        default=str,
    )
    return f"qc_plan_{hashlib.sha1(payload.encode('utf-8')).hexdigest()[:12]}"


def _masked_intervals(curves: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Level 2 sample mask: outlier depths per well/curve become explicit
    exclude_depths entries the table build applies downstream."""
    masked: list[dict[str, Any]] = []
    for curve in curves:
        depths = curve.get("outlier_depths") or []
        if not depths:
            continue
        masked.append({
            "well_id": str(curve.get("well_id") or ""),
            "well_name": str(curve.get("well_name") or ""),
            "curve_name": str(curve.get("curve_name") or ""),
            "measurement": str(curve.get("measurement") or ""),
            "exclude_depths": [float(depth) for depth in depths],
            "reason": "qc_outlier",
        })
    return masked


def _well_flags(curves: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """One outlier flag rollup per well: which wells carry outliers, range
    breaks, or missing samples, and how many of each."""
    by_well: dict[str, dict[str, Any]] = {}
    for curve in curves:
        well_id = str(curve.get("well_id") or "")
        entry = by_well.setdefault(well_id, {
            "well_id": well_id,
            "well_name": str(curve.get("well_name") or well_id),
            "curve_count": 0,
            "outlier_count": 0,
            "out_of_range_count": 0,
            "missing_count": 0,
            "flags": [],
        })
        entry["curve_count"] += 1
        stats = curve.get("stats") or {}
        entry["outlier_count"] += int(stats.get("outlier_count") or 0)
        entry["out_of_range_count"] += int(stats.get("out_of_range_count") or 0)
        entry["missing_count"] += int(curve.get("missing_count") or 0)
    result = []
    for entry in by_well.values():
        flags: list[str] = []
        if entry["outlier_count"]:
            flags.append("outliers")
        if entry["out_of_range_count"]:
            flags.append("out_of_range")
        if entry["missing_count"]:
            flags.append("missing_samples")
        entry["flags"] = flags
        result.append(entry)
    return sorted(result, key=lambda item: item["well_name"])


def _curve_report(
    conn, row: dict[str, Any], well_id: str, dataset_id: str, threshold: float, gap_factor: float,
    method: str, window: int, check_ranges: bool,
) -> dict[str, Any]:
    depths, values = _read_curve(conn, str(row.get("curve_id")))
    well = str(row.get("well_name") or well_id or "?")
    name = str(row.get("curve_name") or "?")
    measurement = str(row.get("measurement") or "")
    valid = values[np.isfinite(values)]
    report: dict[str, Any] = {
        "well_id": well_id,
        "well_name": well,
        "dataset_id": dataset_id,
        "curve_name": name,
        "measurement": str(row.get("measurement") or ""),
        "unit": str(row.get("unit") or ""),
        "sample_count": int(depths.size),
        "valid_count": int(valid.size),
        "missing_count": int(depths.size - valid.size),
    }
    if not depths.size:
        report["flags"] = ["empty"]
        report["outlier_depths"] = []
        report["valid_intervals"] = []
        report["stats"] = {}
        return report
    steps = np.diff(np.sort(depths))
    median_step = float(np.median(steps)) if steps.size else 0.0
    gap_limit = gap_factor * median_step
    gap_count = int((steps > gap_limit).sum()) if median_step > 0 else 0
    largest_gap = float(steps.max()) if steps.size else 0.0
    mean = float(valid.mean()) if valid.size else 0.0
    std = float(valid.std()) if valid.size else 0.0
    finite = np.isfinite(values)
    method_mask = _method_outlier_mask(valid, method, threshold)
    rolling_mask = _rolling_outlier_mask(values, finite, window, threshold)
    combined = np.zeros(len(depths), dtype=bool)
    combined[finite] = method_mask | rolling_mask[finite]
    outliers = int(combined.sum())
    bounds = _plausible_bounds(conn, measurement) if check_ranges and measurement else None
    out_of_range = 0
    if bounds is not None:
        low, high = bounds
        out_of_range_mask = finite & ((values < low) | (values > high))
        out_of_range = int(out_of_range_mask.sum())
        combined |= out_of_range_mask
    outlier_depths = [round(float(depth), 3) for depth in depths[combined][:MAX_OUTLIER_DEPTHS]]
    valid_intervals = _valid_intervals(depths, finite, gap_limit if median_step > 0 else 0.0)
    flags: list[str] = []
    if report["missing_count"]:
        flags.append("missing_samples")
    if gap_count:
        flags.append("depth_gaps")
    if outliers:
        flags.append("outliers")
    if out_of_range:
        flags.append("out_of_range")
    if valid.size and std <= 1e-12:
        flags.append("constant")
    report.update({
        "flags": flags,
        "outlier_depths": outlier_depths,
        "valid_intervals": valid_intervals,
        "stats": {
            "min": round(float(valid.min()), 6) if valid.size else None,
            "max": round(float(valid.max()), 6) if valid.size else None,
            "mean": round(mean, 6),
            "std": round(std, 6),
            "median_depth_step": round(median_step, 6),
            "largest_depth_gap": round(largest_gap, 6),
            "depth_gap_count": gap_count,
            "outlier_count": outliers,
            "outlier_method": method,
            "out_of_range_count": out_of_range,
            "plausible_range": [bounds[0], bounds[1]] if bounds is not None else None,
        },
    })
    return report


def _method_outlier_mask(valid: np.ndarray, method: str, k: float) -> np.ndarray:
    """Global outlier mask over the valid samples. MAD and IQR stay robust
    when the spike itself would drag mean/std (masking)."""
    if not valid.size:
        return np.zeros(0, dtype=bool)
    if method == "mad":
        median = float(np.median(valid))
        mad = float(np.median(np.abs(valid - median)))
        scale = 1.4826 * mad
        if scale <= 0:
            return valid != median
        return np.abs(valid - median) > k * scale
    if method == "iqr":
        first, third = float(np.percentile(valid, 25)), float(np.percentile(valid, 75))
        spread = third - first
        if spread <= 0:
            return (valid < first) | (valid > third)
        return (valid < first - k * spread) | (valid > third + k * spread)
    mean = float(valid.mean())
    std = float(valid.std())
    if std <= 0:
        return np.zeros(valid.shape, dtype=bool)
    return np.abs(valid - mean) > k * std


def _rolling_outlier_mask(values: np.ndarray, finite: np.ndarray, window: int, k: float) -> np.ndarray:
    """Local spike mask: each sample against its centered window median/MAD.
    Catches spikes riding on trends that global statistics miss. Off when 0."""
    mask = np.zeros(len(values), dtype=bool)
    if window < MIN_ROLLING_WINDOW:
        return mask
    radius = window // 2
    for index in range(len(values)):
        if not finite[index]:
            continue
        windowed = values[max(0, index - radius):index + radius + 1]
        windowed = windowed[np.isfinite(windowed)]
        if windowed.size < MIN_ROLLING_SAMPLES:
            continue
        median = float(np.median(windowed))
        scale = 1.4826 * float(np.median(np.abs(windowed - median)))
        if scale <= 0:
            if values[index] != median:
                mask[index] = True
            continue
        if abs(float(values[index]) - median) > k * scale:
            mask[index] = True
    return mask


def _plausible_bounds(conn, measurement: str) -> tuple[float, float] | None:
    """Seeded plausible value range for a measurement, if the project holds one."""
    try:
        row = conn.execute(
            "SELECT min_value, max_value FROM curve_health_defaults WHERE measurement = ? LIMIT 1",
            [measurement],
        ).fetchone()
    except Exception:
        return None
    if not row or row[0] is None or row[1] is None:
        return None
    return (float(row[0]), float(row[1]))


def _valid_intervals(depths: np.ndarray, finite: np.ndarray, gap_limit: float) -> list[list[float]]:
    """Contiguous valid-sample depth ranges. Runs split at missing samples
    and at steps wider than the depth-gap limit, so gaps render as empty."""
    intervals: list[list[float]] = []
    start: float | None = None
    previous = 0.0
    for depth, ok in zip(depths.tolist(), finite.tolist()):
        if not ok:
            if start is not None:
                intervals.append([round(start, 3), round(previous, 3)])
                start = None
            continue
        if start is None:
            start = float(depth)
        elif gap_limit > 0 and float(depth) - previous > gap_limit:
            intervals.append([round(start, 3), round(previous, 3)])
            start = float(depth)
        previous = float(depth)
    if start is not None:
        intervals.append([round(start, 3), round(previous, 3)])
    return intervals[:MAX_VALID_INTERVALS]


def _issues(curves: list[dict[str, Any]], coverage: list[dict[str, Any]], threshold: float, gap_factor: float, method: str) -> list[str]:
    issues: list[str] = []
    label = OUTLIER_METHOD_LABELS.get(method, "sigma")
    for curve in curves:
        name = f"{curve['well_name']} / {curve['curve_name']}"
        flags = curve.get("flags") or []
        stats = curve.get("stats") or {}
        if "empty" in flags:
            issues.append(f"{name}: curve has no samples. Check the scope depth range and curve pick.")
        if "missing_count" in curve and curve["missing_count"]:
            issues.append(f"{name}: {curve['missing_count']} missing or quality-flagged samples.")
        if "depth_gaps" in flags:
            issues.append(
                f"{name}: {stats['depth_gap_count']} depth gap(s) larger than {gap_factor:g}x "
                f"the median step (largest {stats['largest_depth_gap']:g})."
            )
        if "outliers" in flags:
            issues.append(f"{name}: {stats['outlier_count']} outlier(s) beyond {threshold:g} {label}.")
        if "out_of_range" in flags:
            bounds = stats.get("plausible_range") or []
            span = f" [{bounds[0]:g}, {bounds[1]:g}]" if len(bounds) == 2 else ""
            issues.append(
                f"{name}: {stats['out_of_range_count']} sample(s) outside the plausible range{span}."
            )
        if "constant" in flags:
            issues.append(f"{name}: constant values (std ~ 0) — the curve carries no signal.")
    for item in coverage:
        if 0 < item["wells_covered"] < item["wells_total"]:
            issues.append(
                f"'{item['requirement']}' resolves in {item['wells_covered']} of "
                f"{item['wells_total']} wells; wells without it drop out of feature alignment."
            )
    return issues


def _feature_coverage(groups: dict, requirements: list, well_total: int) -> list[dict[str, Any]]:
    coverage: list[dict[str, Any]] = []
    for requirement in requirements:
        if not isinstance(requirement, dict):
            continue
        value = str(requirement.get("value") or "").strip()
        if not value:
            continue
        wells_with = {
            well_id
            for (well_id, _dataset_id), rows in groups.items()
            if any(_matches_feature(row, value) for row in rows)
        }
        coverage.append({
            "requirement": value,
            "wells_covered": len(wells_with),
            "wells_total": well_total,
        })
    return coverage


def _matches_feature(row: dict[str, Any], value: str) -> bool:
    wanted = value.lower()
    requirement = row.get("requirement")
    if isinstance(requirement, dict) and str(requirement.get("value") or "").lower() == wanted:
        return True
    return str(row.get("measurement") or "").lower() == wanted or str(row.get("curve_name") or "").lower() == wanted


def _read_curve(conn, curve_id: str) -> tuple[np.ndarray, np.ndarray]:
    rows = conn.execute(
        "SELECT depth, value, quality_flag FROM curve_data WHERE curve_id = ? ORDER BY depth",
        [curve_id],
    ).fetchall()
    depths = np.array([row[0] for row in rows], dtype=float)
    values = np.array([row[1] if row[2] < 3 and row[1] is not None else np.nan for row in rows], dtype=float)
    return depths, values


def _group_rows(rows: list[dict[str, Any]]) -> dict[tuple[str, str], list[dict[str, Any]]]:
    groups: dict[tuple[str, str], list[dict[str, Any]]] = defaultdict(list)
    for row in rows:
        if isinstance(row, dict):
            groups[(str(row.get("well_id")), str(row.get("dataset_id")))].append(row)
    return groups


def _method_threshold(config: dict[str, Any], method: str, sigmas: float) -> float:
    if method == "mad":
        return _positive_number(config.get("madThreshold"), DEFAULT_MAD_THRESHOLD)
    if method == "iqr":
        return _positive_number(config.get("iqrFences"), DEFAULT_IQR_FENCES)
    return sigmas


def _outlier_method(config: dict[str, Any]) -> str:
    raw = str(config.get("outlierMethod") or "zscore").strip().lower()
    if raw not in OUTLIER_METHODS:
        raise ValueError(f"Outlier method must be one of: {', '.join(OUTLIER_METHODS)}.")
    return raw


def _max_outlier_fraction(config: dict[str, Any]) -> float | None:
    """User-set well-rejection bar: the flagged-sample share above which a
    well is rejected (default 1, i.e. rejection off for quick runs). 0
    rejects on any flagged sample; values >= 1 disable well rejection
    entirely. Unparseable or negative values fall back to the default,
    matching the other numeric QC settings."""
    raw = config.get("maxWellOutlierFraction")
    if raw is None or (isinstance(raw, str) and not raw.strip()):
        return DEFAULT_MAX_WELL_OUTLIER_FRACTION
    try:
        value = float(raw)
    except (TypeError, ValueError):
        return DEFAULT_MAX_WELL_OUTLIER_FRACTION
    if value < 0:
        return DEFAULT_MAX_WELL_OUTLIER_FRACTION
    if value >= 1:
        return None
    return value


def _rolling_window(config: dict[str, Any]) -> int:
    raw = config.get("rollingWindow")
    if raw is None or (isinstance(raw, str) and not raw.strip()):
        return 0
    try:
        window = int(raw)
    except (TypeError, ValueError) as exc:
        raise ValueError("Rolling window must be a whole number of samples (0 turns it off).") from exc
    if window < 0:
        raise ValueError("Rolling window must be 0 or more.")
    return window if window >= MIN_ROLLING_WINDOW else 0


def _plausible_range_enabled(config: dict[str, Any]) -> bool:
    raw = config.get("plausibleRange")
    if raw is None:
        return True
    if isinstance(raw, str):
        return raw.strip().lower() not in {"false", "0", "no", "off"}
    return bool(raw)


def _positive_number(value: Any, fallback: float) -> float:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return fallback
    return number if number > 0 else fallback
