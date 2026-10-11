from __future__ import annotations

from typing import Any

import numpy as np

from petrophysics.prediction.regressor import (
    SUPPORTED_ALGORITHMS,
    algorithm_capabilities,
    apply_log_transform,
    fit_regressor,
    predict_regressor,
    regression_metrics,
    with_well_categories,
)
from services.workflow_ml import features_present_in_scope
from services.workflow_regressor import (
    _log_flags_with_merged_aliases,
    build_labeled_table,
    collapse_duplicate_measurement_features,
    depth_tolerance,
    sample_mask_from_scope,
    scope_default_features,
    split_plan_from_scope,
    target_bounds,
    train_features,
    train_target,
    validate_split_plan_consistency,
    well_indicators_enabled,
    with_well_indicators,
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
        # Inherit mode, same as Train: pick once in Scope.
        features = scope_default_features(scope, target)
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
    # Same-log collapse, same as Train: GR + GR_1 become one gamma_ray.
    features, merged_features = collapse_duplicate_measurement_features(scope, features)
    algorithms = benchmark_algorithms(config)
    tolerance = depth_tolerance(config)
    bounds = target_bounds(config)
    random_state = _random_state(config)

    table, _masked = build_labeled_table(
        conn, scope, features, target, tolerance,
        exclude_depths=sample_mask_from_scope(scope),
    )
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

    flags = _log_flags_with_merged_aliases(config, resolvable, features, merged_features)
    transformed = apply_log_transform(matrix[:, :-1], flags)
    usable = np.isfinite(transformed).all(axis=1)
    if int(usable.sum()) < 2:
        raise ValueError(
            f"Need at least 2 rows for '{target}' after log transforms. "
            "Check for non-positive values or widen the scope."
        )
    transformed, y = transformed[usable], matrix[usable, -1]
    rows = [row for row, keep in zip(rows, usable) if keep]

    # Leakage guard: when a QC split plan rides on the scope, every RMSE/R2
    # number is computed exclusively over train_wells. Blind wells are not
    # scored here (they belong to the final honest evaluation in Train), and
    # excluded wells never influence the ranking.
    plan = split_plan_from_scope(scope)
    validate_split_plan_consistency(scope)
    if plan and (plan.get("train_wells") or plan.get("blind_wells")):
        train_names = {str(name).lower() for name in plan.get("train_wells") or []}
        if train_names:
            rows, transformed, y = _restrict_to_train_wells(rows, transformed, y, train_names)
            if not rows:
                raise ValueError(
                    "No benchmark rows remain after restricting to the QC split plan's "
                    "train wells. Check the split plan or widen the scope."
                )

    wells = _well_keys(rows)
    if len(wells) < 2:
        raise ValueError(
            "Benchmark cross-validation needs at least 2 wells with the target in the scope. "
            "Scope more wells, or use the Train node for a single-well fit."
        )
    # Well indicators (when enabled) are built once over the full matrix so
    # every LOWO fold shares identical columns; held-out wells encode as zeros.
    # Native-categorical algorithms (CatBoost) instead receive well names per
    # fold and encode them internally; no indicator columns are needed.
    indicator_wells: list[str] = []
    if well_indicators_enabled(config):
        transformed, indicator_wells = with_well_indicators(transformed, rows)
    cat_names = (
        [str(row.well_name or row.well_id) for row in rows]
        if any(algorithm_capabilities(name).get("native_categories", False) for name in algorithms)
        else []
    )
    results = [
        _score_algorithm(algorithm, transformed, y, rows, wells, random_state, features, flags, cat_names or None)
        for algorithm in algorithms
    ]
    results.sort(key=lambda item: item["rmse"])
    coverage_ruling = _enforce_qc_coverage_ruling(scope, features, dropped)
    return {
        "target": target,
        "feature_names": features,
        "dropped_features": dropped,
        "merged_features": merged_features,
        "sample_count": int(y.size),
        "well_count": len(wells),
        "cv_mode": "leave_one_well_out",
        "results": results,
        "best_algorithm": results[0]["algorithm"],
        "qc_plan_id": str(plan.get("plan_id") or "") if plan else "",
        "well_indicator_wells": indicator_wells,
        "feature_coverage_ruling": coverage_ruling,
    }


def _restrict_to_train_wells(rows: list, transformed: np.ndarray, y: np.ndarray, train_names: set[str]):
    keep = [str(row.well_name or "").lower() in train_names or str(row.well_id).lower() in train_names for row in rows]
    if all(keep):
        return rows, transformed, y
    mask = np.array(keep, dtype=bool)
    return (
        [row for row, ok in zip(rows, keep) if ok],
        transformed[mask],
        y[mask],
    )


def _enforce_qc_coverage_ruling(
    scope: dict[str, Any], features: list[str], dropped: list[str]
) -> dict[str, Any] | None:
    """Leakage guard: when Benchmark's dropped_features conflict with the QC
    Audit's feature coverage, the QC Audit ruling wins. A feature the user
    required in Scope (coverage entry present) must not be silently dropped
    by the benchmark path — flag it so the scope gets repaired before Train."""
    metadata = scope.get("metadata") if isinstance(scope, dict) else None
    coverage = metadata.get("qc_feature_coverage") if isinstance(metadata, dict) else None
    if not isinstance(coverage, list) or not dropped:
        return None
    conflicts: list[str] = []
    for feature in dropped:
        wanted = feature.lower()
        for item in coverage:
            if not isinstance(item, dict):
                continue
            if str(item.get("requirement") or "").lower() == wanted:
                conflicts.append(feature)
                break
    if not conflicts:
        return None
    return {
        "rule": "qc_audit_wins",
        "conflicting_features": conflicts,
        "action": "flagged",
        "detail": (
            f"QC Audit required [{', '.join(conflicts)}] in Scope but the benchmark "
            "could not resolve them; the QC ruling stands — re-scope these features before training."
        ),
    }


def _score_algorithm(
    algorithm: str,
    transformed: np.ndarray,
    y: np.ndarray,
    rows: list,
    wells: list[tuple[str, str]],
    random_state: int,
    feature_names: list[str] | None = None,
    log_flags: list[bool] | None = None,
    cat_names: list[str] | None = None,
) -> dict[str, Any]:
    """Out-of-fold scores: each well is predicted by a model that never saw it."""
    native = bool(algorithm_capabilities(algorithm).get("native_categories", False))
    names = cat_names if (cat_names and native) else None
    prediction = np.full(y.shape, np.nan)
    per_well: list[dict[str, Any]] = []
    for well_id, well_name in wells:
        test = np.array([i for i, row in enumerate(rows) if str(row.well_id) == well_id], dtype=int)
        train = np.array([i for i in range(len(rows)) if str(rows[i].well_id) != well_id], dtype=int)
        model = fit_regressor(
            transformed[train], y[train], algorithm, random_state,
            feature_names=feature_names, log_flags=log_flags,
            cat_values=[names[i] for i in train.tolist()] if names else None,
        )
        test_matrix = (
            with_well_categories(transformed[test], [names[i] for i in test.tolist()])
            if names
            else transformed[test]
        )
        prediction[test] = predict_regressor(model, test_matrix)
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
