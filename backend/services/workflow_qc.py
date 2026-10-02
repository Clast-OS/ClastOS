from __future__ import annotations

from collections import defaultdict
from typing import Any

import numpy as np

DEFAULT_OUTLIER_SIGMAS = 4.0
DEFAULT_DEPTH_GAP_FACTOR = 5.0


def audit_scope(conn, scope: dict[str, Any], config: dict[str, Any]) -> dict[str, Any]:
    """Per-curve QC report over the scope: missing samples, depth gaps, outliers,
    constant curves, and per-requirement well coverage. Pure report; never mutates data."""
    resolved = scope.get("resolved") or []
    if not resolved:
        raise ValueError("QC Audit requires a Scope Oracle output with resolved curves.")
    sigma = _positive_number(config.get("outlierSigmas"), DEFAULT_OUTLIER_SIGMAS)
    gap_factor = _positive_number(config.get("depthGapFactor"), DEFAULT_DEPTH_GAP_FACTOR)
    groups = _group_rows(resolved)
    curves: list[dict[str, Any]] = []
    wells: set[str] = set()
    for (well_id, dataset_id), rows in sorted(groups.items()):
        for row in rows:
            curves.append(_curve_report(conn, row, well_id, dataset_id, sigma, gap_factor))
            wells.add(well_id)
    coverage = _feature_coverage(groups, scope.get("requirements") or [], len(wells))
    issues = _issues(curves, coverage, sigma, gap_factor)
    return {
        "status": "warning" if issues else "ok",
        "curve_count": len(curves),
        "well_count": len(wells),
        "curves": curves,
        "feature_coverage": coverage,
        "issues": issues,
        "thresholds": {"outlier_sigmas": sigma, "depth_gap_factor": gap_factor},
    }


def _curve_report(
    conn, row: dict[str, Any], well_id: str, dataset_id: str, sigma: float, gap_factor: float
) -> dict[str, Any]:
    depths, values = _read_curve(conn, str(row.get("curve_id")))
    well = str(row.get("well_name") or well_id or "?")
    name = str(row.get("curve_name") or "?")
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
        report["stats"] = {}
        return report
    steps = np.diff(np.sort(depths))
    median_step = float(np.median(steps)) if steps.size else 0.0
    gap_limit = gap_factor * median_step
    gap_count = int((steps > gap_limit).sum()) if median_step > 0 else 0
    largest_gap = float(steps.max()) if steps.size else 0.0
    mean = float(valid.mean()) if valid.size else 0.0
    std = float(valid.std()) if valid.size else 0.0
    outliers = int((np.abs(valid - mean) > sigma * std).sum()) if std > 0 else 0
    flags: list[str] = []
    if report["missing_count"]:
        flags.append("missing_samples")
    if gap_count:
        flags.append("depth_gaps")
    if outliers:
        flags.append("outliers")
    if valid.size and std <= 1e-12:
        flags.append("constant")
    report.update({
        "flags": flags,
        "stats": {
            "min": round(float(valid.min()), 6) if valid.size else None,
            "max": round(float(valid.max()), 6) if valid.size else None,
            "mean": round(mean, 6),
            "std": round(std, 6),
            "median_depth_step": round(median_step, 6),
            "largest_depth_gap": round(largest_gap, 6),
            "depth_gap_count": gap_count,
            "outlier_count": outliers,
        },
    })
    return report


def _issues(curves: list[dict[str, Any]], coverage: list[dict[str, Any]], sigma: float, gap_factor: float) -> list[str]:
    issues: list[str] = []
    for curve in curves:
        label = f"{curve['well_name']} / {curve['curve_name']}"
        flags = curve.get("flags") or []
        stats = curve.get("stats") or {}
        if "empty" in flags:
            issues.append(f"{label}: curve has no samples. Check the scope depth range and curve pick.")
        if "missing_count" in curve and curve["missing_count"]:
            issues.append(f"{label}: {curve['missing_count']} missing or quality-flagged samples.")
        if "depth_gaps" in flags:
            issues.append(
                f"{label}: {stats['depth_gap_count']} depth gap(s) larger than {gap_factor:g}x "
                f"the median step (largest {stats['largest_depth_gap']:g})."
            )
        if "outliers" in flags:
            issues.append(f"{label}: {stats['outlier_count']} outlier(s) beyond {sigma:g} sigma.")
        if "constant" in flags:
            issues.append(f"{label}: constant values (std ~ 0) — the curve carries no signal.")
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


def _positive_number(value: Any, fallback: float) -> float:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return fallback
    return number if number > 0 else fallback
