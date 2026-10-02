from __future__ import annotations

from typing import Any

import numpy as np

from petrophysics.prediction.regressor import (
    SUPPORTED_ALGORITHMS,
    apply_log_transform,
    fit_regressor,
    predict_regressor,
    regression_metrics,
)
from services.workflow_ml import features_present_in_scope
from services.workflow_regressor import (
    build_labeled_table,
    depth_tolerance,
    log_feature_flags,
    target_bounds,
    train_features,
    train_target,
)

DEFAULT_ALGORITHMS = ("extratrees", "random_forest")


def benchmark_algorithms(config: dict[str, Any]) -> list[str]:
    raw = config.get("algorithms")
    if isinstance(raw, str) and raw.strip():
        values = [item.strip().lower() for item in raw.split(",") if item.strip()]
    elif isinstance(raw, list):
        values = [str(item).strip().lower() for item in raw if str(item).strip()]
    else:
        values = []
    unique: list[str] = []
    for value in values:
        if value not in unique:
            unique.append(value)
    if not unique:
        unique = list(DEFAULT_ALGORITHMS)
    invalid = [value for value in unique if value not in SUPPORTED_ALGORITHMS]
    if invalid:
        raise ValueError(
            f"Unsupported algorithm(s): {', '.join(invalid)}. Choose from: {', '.join(SUPPORTED_ALGORITHMS)}."
        )
    return unique


def run_benchmark(conn, scope: dict[str, Any], config: dict[str, Any]) -> dict[str, Any]:
    """Score each requested algorithm with whole-well leave-one-well-out
    cross-validation (resubstitution when the scope holds a single well)."""
    features = train_features(config)
    target = train_target(config)
    if not features:
        raise ValueError(
            "No features selected. Pick feature measurements so the benchmark can align curves."
        )
    resolvable = features_present_in_scope(scope, features)
    dropped = [name for name in features if name.lower() not in {item.lower() for item in resolvable}]
    if not resolvable:
        raise ValueError(
            f"None of [{', '.join(features)}] resolve in the scope. "
            "Pick feature measurements the scoped wells actually hold."
        )
    features = resolvable
    algorithms = benchmark_algorithms(config)
    tolerance = depth_tolerance(config)
    bounds = target_bounds(config)
    random_state = _random_state(config)

    table = build_labeled_table(conn, scope, features, target, tolerance)
    matrix, rows = table.matrix, list(table.rows)
    if bounds is not None:
        low, high = bounds
        in_bounds = (matrix[:, -1] >= low) & (matrix[:, -1] <= high)
        if not bool(in_bounds.any()):
            raise ValueError(
                f"No rows for '{target}' inside bounds {low:g} to {high:g}. "
                "Widen Target bounds or check the scope."
            )
        matrix = matrix[in_bounds]
        rows = [row for row, keep in zip(rows, in_bounds) if keep]

    flags = log_feature_flags(config, features)
    transformed = apply_log_transform(matrix[:, :-1], flags)
    usable = np.isfinite(transformed).all(axis=1)
    if int(usable.sum()) < 2:
        raise ValueError(
            f"Need at least 2 rows for '{target}' after log transforms. "
            "Check for non-positive values or widen the scope."
        )
    transformed, y = transformed[usable], matrix[usable, -1]
    rows = [row for row, keep in zip(rows, usable) if keep]

    wells = _well_keys(rows)
    if len(wells) < 2:
        raise ValueError(
            "Benchmark cross-validation needs at least 2 wells with the target in the scope. "
            "Scope more wells, or use the Train node for a single-well fit."
        )
    results = [_score_algorithm(algorithm, transformed, y, rows, wells, random_state) for algorithm in algorithms]
    results.sort(key=lambda item: item["rmse"])
    return {
        "target": target,
        "feature_names": features,
        "dropped_features": dropped,
        "sample_count": int(y.size),
        "well_count": len(wells),
        "cv_mode": "leave_one_well_out",
        "results": results,
        "best_algorithm": results[0]["algorithm"],
    }


def _score_algorithm(
    algorithm: str,
    transformed: np.ndarray,
    y: np.ndarray,
    rows: list,
    wells: list[tuple[str, str]],
    random_state: int,
) -> dict[str, Any]:
    """Out-of-fold scores: each well is predicted by a model that never saw it."""
    prediction = np.full(y.shape, np.nan)
    per_well: list[dict[str, Any]] = []
    for well_id, well_name in wells:
        test = np.array([i for i, row in enumerate(rows) if str(row.well_id) == well_id], dtype=int)
        train = np.array([i for i in range(len(rows)) if str(rows[i].well_id) != well_id], dtype=int)
        model = fit_regressor(transformed[train], y[train], algorithm, random_state)
        prediction[test] = predict_regressor(model, transformed[test])
        per_well.append({
            "well_id": well_id,
            "well_name": well_name,
            **regression_metrics(y[test], prediction[test]),
        })
    return {
        "algorithm": algorithm,
        "fold_count": len(wells),
        "resubstitution": False,
        **regression_metrics(y, prediction),
        "per_well": per_well,
    }


def _well_keys(rows: list) -> list[tuple[str, str]]:
    seen: set[str] = set()
    wells: list[tuple[str, str]] = []
    for row in rows:
        well_id = str(row.well_id)
        if well_id not in seen:
            seen.add(well_id)
            wells.append((well_id, str(row.well_name or well_id)))
    return wells


def _random_state(config: dict[str, Any]) -> int:
    try:
        return int(config.get("randomState") or 42)
    except (TypeError, ValueError) as exc:
        raise ValueError("Random seed must be a whole number.") from exc
