from __future__ import annotations

from typing import Any

import numpy as np

from petrophysics.prediction.regressor import (
    CalibratedGardner,
    classic_gardner,
    fit_gardner,
    predict_regressor,
    regression_metrics,
)
from services.workflow_regressor import (
    build_labeled_table,
    depth_tolerance,
    lookup_target_measurement,
    lookup_target_unit,
)

MODES = ("calibrated", "classic")


def physics_density_feature(config: dict[str, Any]) -> str:
    raw = config.get("densityFeature")
    if isinstance(raw, str) and raw.strip():
        return raw.strip()
    return "bulk_density"


def physics_target(config: dict[str, Any]) -> str:
    raw = config.get("targetMeasurement")
    if isinstance(raw, str) and raw.strip():
        return raw.strip()
    return "DT"


def physics_mode(config: dict[str, Any]) -> str:
    raw = str(config.get("mode") or "calibrated").strip().lower()
    if raw not in MODES:
        raise ValueError(f"Prior mode must be one of: {', '.join(MODES)}.")
    return raw


def physics_curve_name(config: dict[str, Any], target: str) -> str:
    raw = config.get("curveName")
    if isinstance(raw, str) and raw.strip():
        return raw.strip()
    return f"{target}_GARDNER"


def compute_gardner_prior(conn, scope: dict[str, Any], config: dict[str, Any]) -> list[dict[str, Any]]:
    """Gardner sonic baseline per density curve in scope.

    Calibrated mode fits the power law on target-bearing rows (same table
    machinery as Train); classic mode uses textbook constants and needs no
    target. Predictions cover every valid density sample, so the baseline
    spans depths where ML rows cannot align. Wells without usable density
    are skipped with a note; total failure still errors.
    """
    resolved = scope.get("resolved") or []
    if not resolved:
        raise ValueError("Connect a Scope node to the physics prior's scope input first.")
    density = physics_density_feature(config)
    target = physics_target(config)
    mode = physics_mode(config)
    tolerance = depth_tolerance(config)
    density_rows = [row for row in resolved if isinstance(row, dict) and _matches(row, density)]
    if not density_rows:
        raise ValueError(
            f"No density curve matching '{density}' in the scope. "
            "Add it to the Scope requirements (measurement or mnemonic)."
        )
    estimator = _calibrate(conn, scope, density, target, tolerance) if mode == "calibrated" else classic_gardner(0)
    curve_name = physics_curve_name(config, target)
    unit = lookup_target_unit(conn, scope, target)
    measurement = lookup_target_measurement(scope, target)
    results: list[dict[str, Any]] = []
    skipped: list[str] = []
    for row in density_rows:
        report = _prior_curve(conn, row, resolved, estimator, mode, tolerance, target)
        if report is None:
            skipped.append(str(row.get("well_name") or row.get("well_id") or "?"))
            continue
        report["curve_name"] = curve_name
        report["unit"] = unit
        report["measurement"] = measurement
        results.append(report)
    if not results:
        raise ValueError(
            f"No usable density samples for '{density}' in the scope. "
            "Check quality flags and the depth range."
        )
    for report in results:
        report["summary"]["skipped_wells"] = sorted(set(skipped))
    return results


def _calibrate(conn, scope: dict[str, Any], density: str, target: str, tolerance: float) -> CalibratedGardner:
    """Fit the power law on complete density+target rows across all wells."""
    if _target_row(scope.get("resolved") or [], target) is None:
        raise ValueError(
            f"Target '{target}' is not in the scope: calibrated mode needs it. "
            "Add the target to the Scope requirements or switch mode to 'classic'."
        )
    table, _masked = build_labeled_table(conn, scope, [density], target, tolerance)
    matrix = table.matrix
    if matrix.shape[0] < 2:
        raise ValueError(
            f"Need at least 2 complete rows for '{density}' + '{target}' to calibrate. "
            "Widen the scope or switch mode to 'classic'."
        )
    return fit_gardner(matrix[:, :-1], matrix[:, -1], [density], [False])


def _prior_curve(
    conn, row: dict[str, Any], resolved: list[dict[str, Any]], estimator: CalibratedGardner,
    mode: str, tolerance: float, target: str,
) -> dict[str, Any] | None:
    well_id = str(row.get("well_id"))
    well_name = str(row.get("well_name") or well_id)
    rows = conn.execute(
        "SELECT depth, value, quality_flag FROM curve_data WHERE curve_id = ? ORDER BY depth",
        [str(row.get("curve_id"))],
    ).fetchall()
    depths = np.array([item[0] for item in rows], dtype=float)
    values = np.array(
        [item[1] if item[2] < 3 and item[1] is not None else np.nan for item in rows],
        dtype=float,
    )
    if not depths.size:
        return None
    with np.errstate(divide="ignore", invalid="ignore"):
        predicted = np.asarray(predict_regressor(estimator, values.reshape(-1, 1)), dtype=float)
    predicted[~np.isfinite(values) | (values <= 0)] = np.nan
    if not bool(np.isfinite(predicted).any()):
        return None
    summary: dict[str, Any] = {
        "well_id": well_id,
        "well_name": well_name,
        "density_curve": str(row.get("curve_name") or "?"),
        "mode": mode,
        "sample_count": int(depths.size),
        "valid_count": int(np.isfinite(predicted).sum()),
        "calibration": (
            {"intercept": estimator.intercept, "slope": estimator.slope}
            if mode == "calibrated"
            else {"alpha": 0.23, "beta": 0.25}
        ),
    }
    overlap = _score_overlap(conn, resolved, row, depths, predicted, target, tolerance)
    if overlap is not None:
        summary.update(overlap)
    return {
        "well_id": well_id,
        "well_name": well_name,
        "dataset_id": str(row.get("dataset_id")),
        "source_curve_id": str(row.get("curve_id")),
        "curve_name": "",
        "unit": "",
        "measurement": "",
        "depth": [round(float(item), 3) for item in depths.tolist()],
        "value": [None if not np.isfinite(item) else round(float(item), 4) for item in predicted.tolist()],
        "summary": summary,
    }


def _score_overlap(
    conn, resolved: list[dict[str, Any]], row: dict[str, Any], depths: np.ndarray,
    predicted: np.ndarray, target: str, tolerance: float,
) -> dict[str, Any] | None:
    """RMSE/R2 of the prior where measured target overlaps, same well."""
    same_well = [
        item for item in resolved
        if isinstance(item, dict) and str(item.get("well_id")) == str(row.get("well_id"))
    ]
    matches = [item for item in same_well if _matches(item, target)]
    if not matches:
        return None
    same_dataset = [item for item in matches if str(item.get("dataset_id")) == str(row.get("dataset_id"))]
    target_row = same_dataset[0] if same_dataset else matches[0]
    rows = conn.execute(
        "SELECT depth, value, quality_flag FROM curve_data WHERE curve_id = ? ORDER BY depth",
        [str(target_row.get("curve_id"))],
    ).fetchall()
    actual_depths = np.array([item[0] for item in rows], dtype=float)
    actual_values = np.array(
        [item[1] if item[2] < 3 and item[1] is not None else np.nan for item in rows],
        dtype=float,
    )
    if not actual_depths.size:
        return None
    indices = np.searchsorted(actual_depths, depths)
    pairs: list[tuple[float, float]] = []
    for i, depth in enumerate(depths.tolist()):
        if not np.isfinite(predicted[i]):
            continue
        candidates = []
        if indices[i] < len(actual_depths):
            candidates.append(indices[i])
        if indices[i] > 0:
            candidates.append(indices[i] - 1)
        if not candidates:
            continue
        best = min(candidates, key=lambda j: abs(float(actual_depths[j]) - depth))
        if abs(float(actual_depths[best]) - depth) <= tolerance and np.isfinite(actual_values[best]):
            pairs.append((float(actual_values[best]), float(predicted[i])))
    if not pairs:
        return None
    actual_array = np.array([item[0] for item in pairs])
    predicted_array = np.array([item[1] for item in pairs])
    return {"overlap_count": len(pairs), **regression_metrics(actual_array, predicted_array)}


def _matches(row: dict[str, Any], value: str) -> bool:
    wanted = value.lower()
    requirement = row.get("requirement")
    if isinstance(requirement, dict) and str(requirement.get("value") or "").lower() == wanted:
        return True
    return str(row.get("measurement") or "").lower() == wanted or str(
        row.get("curve_name") or ""
    ).lower() == wanted


def _target_row(resolved: list[dict[str, Any]], target: str) -> dict[str, Any] | None:
    for row in resolved:
        if isinstance(row, dict) and _matches(row, target):
            return row
    return None
