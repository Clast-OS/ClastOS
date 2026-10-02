from __future__ import annotations

from typing import Any

import numpy as np

from petrophysics.prediction.regressor import (
    DEFAULT_ALGORITHM,
    SUPPORTED_ALGORITHMS,
    apply_log_transform,
    deserialize_estimator,
    fit_regressor,
    normalize_name,
    predict_regressor,
    regression_metrics,
    serialize_estimator,
)
from services.workflow_ml import FeatureTable, build_feature_table, features_present_in_scope


def train_features(config: dict[str, Any]) -> list[str]:
    raw = config.get("featureMeasurements")
    if isinstance(raw, str) and raw.strip():
        return _unique([item.strip() for item in raw.split(",") if item.strip()])
    return []


def train_target(config: dict[str, Any]) -> str:
    raw = config.get("targetMeasurement")
    if isinstance(raw, str) and raw.strip():
        return raw.strip()
    raise ValueError("No target selected. Pick a target measurement in the Train node.")


def blind_well_ids(config: dict[str, Any]) -> list[str]:
    raw = config.get("blindWellIds")
    if isinstance(raw, str) and raw.strip():
        return _unique([item.strip() for item in raw.split(",") if item.strip()])
    if isinstance(raw, list):
        return _unique([str(item).strip() for item in raw if str(item).strip()])
    return []


def target_bounds(config: dict[str, Any]) -> tuple[float, float] | None:
    """Optional plausible range as 'min,max'. Empty means no bounds filtering."""
    raw = config.get("targetBounds")
    text = str(raw).strip() if raw is not None else ""
    if not text:
        return None
    parts = [item.strip() for item in text.split(",")]
    try:
        low, high = float(parts[0]), float(parts[1])
    except (IndexError, ValueError) as exc:
        raise ValueError(
            "Target bounds must look like 'min,max' (for example '40,200')."
        ) from exc
    if not len(parts) == 2 or not high > low:
        raise ValueError("Target bounds must look like 'min,max' with max above min.")
    return low, high


def log_feature_flags(config: dict[str, Any], features: list[str]) -> list[bool]:
    """Explicit per-feature log10 selection. No guessing: empty means no transforms."""
    raw = config.get("logFeatures")
    if isinstance(raw, str) and raw.strip():
        wanted = {normalize_name(item) for item in raw.split(",") if item.strip()}
    elif isinstance(raw, list):
        wanted = {normalize_name(item) for item in raw}
    else:
        wanted = set()
    return [normalize_name(name) in wanted for name in features]


def depth_tolerance(config: dict[str, Any]) -> float:
    try:
        tolerance = float(config.get("depthTolerance") or 0.01)
    except (TypeError, ValueError) as exc:
        raise ValueError("Depth tolerance must be a number.") from exc
    if tolerance <= 0:
        raise ValueError("Depth tolerance must be above zero.")
    return tolerance


def regressor_requirements(config: dict[str, Any]) -> list[str]:
    """Features plus target when set: every curve the train/predict path needs from scope."""
    raw = config.get("targetMeasurement")
    target = raw.strip() if isinstance(raw, str) and raw.strip() else ""
    return _unique(train_features(config) + ([target] if target else []))


def build_labeled_table(
    conn, scope: dict[str, Any], features: list[str], target: str, tolerance: float
) -> FeatureTable:
    """Feature matrix with the target as the last column. Rows without a target are dropped."""
    _assert_target_in_scope(scope, target)
    table = build_feature_table(
        conn,
        scope,
        {
            "featureMeasurements": ",".join(features + [target]),
            "depthTolerance": tolerance,
            "missingPolicy": "drop",
            "standardize": False,
        },
    )
    ordered = _order_columns(table, features, target)
    return ordered


def build_feature_only_table(
    conn, scope: dict[str, Any], features: list[str], tolerance: float, missing_policy: str
) -> FeatureTable:
    """Feature matrix for prediction. The target is optional here."""
    policy = str(missing_policy or "drop").strip().lower()
    if policy not in ("drop", "mean"):
        raise ValueError("Missing values must be 'drop' or 'mean'.")
    return build_feature_table(
        conn,
        scope,
        {
            "featureMeasurements": ",".join(features),
            "depthTolerance": tolerance,
            "missingPolicy": policy,
            "standardize": False,
        },
    )


def split_blind_indices(rows: list, blind_ids: list[str]) -> tuple[np.ndarray, np.ndarray, list[str], list[str]]:
    """Split row positions into train/blind by well id or well name. Whole wells only."""
    wanted = {str(item) for item in blind_ids}
    wanted_lower = {item.lower() for item in wanted}
    blind_positions: list[int] = []
    matched: set[str] = set()
    for position, row in enumerate(rows):
        well_id, well_name = str(row.well_id), str(row.well_name)
        if well_id in wanted or well_name in wanted or well_name.lower() in wanted_lower:
            blind_positions.append(position)
            matched.add(well_id if well_id in wanted else well_name)
    blind = np.array(blind_positions, dtype=int)
    train = np.array([i for i in range(len(rows)) if i not in set(blind_positions)], dtype=int)
    unmatched = [item for item in blind_ids if item not in matched and item.lower() not in {m.lower() for m in matched}]
    return train, blind, sorted(matched), unmatched


def lookup_target_unit(conn, scope: dict[str, Any], target: str) -> str:
    """Unit of the first scope curve matching the target. Empty string when unknown."""
    row = _target_scope_row(scope, target)
    if row is None:
        return ""
    found = conn.execute("SELECT unit FROM curves WHERE curve_id = ?", [str(row.get("curve_id"))]).fetchone()
    return str(found[0]) if found and found[0] else ""


def lookup_target_measurement(scope: dict[str, Any], target: str) -> str:
    """Canonical measurement of the scope curve matching the target, so predicted
    curves inherit the same measurement identity as the training variable."""
    row = _target_scope_row(scope, target)
    if row is None:
        return ""
    return str(row.get("measurement") or "").strip()


def _target_scope_row(scope: dict[str, Any], target: str) -> dict[str, Any] | None:
    wanted = normalize_name(target)
    for row in scope.get("resolved") or []:
        if not isinstance(row, dict):
            continue
        requirement = row.get("requirement")
        candidates = [
            str(requirement.get("value") or "").lower() if isinstance(requirement, dict) else "",
            str(row.get("measurement") or "").lower(),
            str(row.get("curve_name") or "").lower(),
        ]
        if wanted in candidates:
            return row
    return None


def train_model(conn, scope: dict[str, Any], config: dict[str, Any]) -> tuple[dict[str, Any], dict[str, Any]]:
    """Fit on target-bearing rows, hold out blind wells, return (model, summary)."""
    features = train_features(config)
    target = train_target(config)
    if not features:
        raise ValueError(
            "No features selected. Pick feature measurements in the Train node "
            "(“Use scope curves”) so the scope resolves them."
        )
    # The scope is the source of truth: only resolved features are requested.
    # Anything else (stale defaults included) is skipped and reported.
    requested = list(features)
    resolvable = features_present_in_scope(scope, features)
    dropped = [name for name in features if name.lower() not in {item.lower() for item in resolvable}]
    if not resolvable:
        raise ValueError(
            f"None of [{', '.join(features)}] resolve in the scope. "
            "Pick feature measurements the scoped wells actually hold."
        )
    features = resolvable
    algorithm = str(config.get("algorithm") or DEFAULT_ALGORITHM).strip().lower()
    if algorithm not in SUPPORTED_ALGORITHMS:
        raise ValueError(f"Algorithm must be one of: {', '.join(SUPPORTED_ALGORITHMS)}.")
    random_state = _random_state(config)
    tolerance = depth_tolerance(config)
    bounds = target_bounds(config)

    table = build_labeled_table(conn, scope, features, target, tolerance)
    matrix = table.matrix
    rows = list(table.rows)
    if bounds is not None:
        low, high = bounds
        in_bounds = (matrix[:, -1] >= low) & (matrix[:, -1] <= high)
        if not bool(in_bounds.any()):
            raise ValueError(
                f"No training rows for '{target}' inside bounds {low:g} to {high:g}. "
                "Widen Target bounds or check the scope."
            )
        matrix = matrix[in_bounds]
        rows = [row for row, keep in zip(rows, in_bounds) if keep]

    flags = log_feature_flags(config, features)
    transformed = apply_log_transform(matrix[:, :-1], flags)
    usable = np.isfinite(transformed).all(axis=1)
    if int(usable.sum()) < 2:
        raise ValueError(
            f"Need at least 2 training rows for '{target}' after log transforms. "
            "Check for non-positive resistivity values or widen the scope."
        )
    transformed, y_all = transformed[usable], matrix[usable, -1]
    rows = [row for row, keep in zip(rows, usable) if keep]

    requested = blind_well_ids(config)
    train_idx, blind_idx, matched, unmatched = split_blind_indices(rows, requested)
    if requested and unmatched:
        raise ValueError(
            f"Blind well(s) not found in the scope: {', '.join(unmatched)}. "
            "Use well names or ids from the scoped wells."
        )
    if train_idx.size < 2:
        raise ValueError("Need at least 2 training rows outside the blind wells. Scope more wells.")

    estimator = fit_regressor(transformed[train_idx], y_all[train_idx], algorithm, random_state)
    if blind_idx.size:
        scored = regression_metrics(y_all[blind_idx], predict_regressor(estimator, transformed[blind_idx]))
        resubstitution = False
        blind_wells = sorted({str(rows[i].well_name or rows[i].well_id) for i in blind_idx.tolist()})
    else:
        scored = regression_metrics(y_all[train_idx], predict_regressor(estimator, transformed[train_idx]))
        resubstitution = True
        blind_wells = []

    model = {
        "algorithm": algorithm,
        "feature_names": features,
        "target": target,
        "target_bounds": list(bounds) if bounds is not None else None,
        "target_unit": lookup_target_unit(conn, scope, target),
        "target_measurement": lookup_target_measurement(scope, target),
        "log_flags": flags,
        "random_state": random_state,
        "estimator": serialize_estimator(estimator),
    }
    summary = {
        "algorithm": algorithm,
        "feature_names": features,
        "requested_features": requested,
        "dropped_features": dropped,
        "target": target,
        "train_sample_count": int(train_idx.size),
        "blind_sample_count": int(blind_idx.size),
        "blind_wells": blind_wells,
        "resubstitution": resubstitution,
        **scored,
    }
    return model, summary


def predict_table(
    conn, scope: dict[str, Any], model: dict[str, Any], config: dict[str, Any]
) -> tuple[list[dict[str, Any]], FeatureTable, np.ndarray]:
    """Apply a trained model to scoped features. Returns (rows, table, predictions)."""
    for key in ("feature_names", "target", "estimator", "log_flags"):
        if key not in model:
            raise ValueError("This model bundle is incomplete. Retrain it with the Train node.")
    features = [str(item) for item in model["feature_names"]]
    flags = [bool(item) for item in model["log_flags"]]
    if len(flags) != len(features):
        raise ValueError("This model bundle is corrupted (feature/transform mismatch). Retrain it.")
    table = build_feature_only_table(conn, scope, features, depth_tolerance(config), config.get("missingPolicy"))
    transformed = apply_log_transform(table.matrix, flags)
    usable = np.isfinite(transformed).all(axis=1)
    if not bool(usable.any()):
        raise ValueError("No complete feature rows to predict on. Check the scope and missing-values policy.")
    estimator = deserialize_estimator(model["estimator"])
    predictions = predict_regressor(estimator, transformed[usable])
    kept = [row for row, keep in zip(table.rows, usable) if keep]
    return kept, table, predictions


def _assert_target_in_scope(scope: dict[str, Any], target: str) -> None:
    wanted = normalize_name(target)
    available: list[str] = []
    seen: set[str] = set()
    for row in scope.get("resolved") or []:
        if not isinstance(row, dict):
            continue
        requirement = row.get("requirement")
        candidates = [
            str(requirement.get("value") or "").lower() if isinstance(requirement, dict) else "",
            str(row.get("measurement") or "").lower(),
            str(row.get("curve_name") or "").lower(),
        ]
        if wanted in candidates:
            return
        label = str(row.get("curve_name") or row.get("measurement") or "").strip()
        if label and label.lower() not in seen:
            seen.add(label.lower())
            available.append(label)
    hint = f" Scope currently resolves: {', '.join(available[:12])}." if available else ""
    raise ValueError(
        f"Target '{target}' was not found in the scope.{hint} "
        "Add it to the Scope requirements (measurement or mnemonic) so training rows carry a label."
    )


def _order_columns(table: FeatureTable, features: list[str], target: str) -> FeatureTable:
    """Reorder matrix columns to features-then-target regardless of requirement order."""
    ordered_names = features + [target]
    index_of = {normalize_name(name): i for i, name in enumerate(table.feature_names)}
    positions = []
    for name in ordered_names:
        position = index_of.get(normalize_name(name))
        if position is None:
            raise ValueError(f"Feature '{name}' did not resolve to a scope curve.")
        positions.append(position)
    return FeatureTable(feature_names=ordered_names, rows=table.rows, matrix=table.matrix[:, positions])


def _random_state(config: dict[str, Any]) -> int:
    try:
        return int(config.get("randomState") or 42)
    except (TypeError, ValueError) as exc:
        raise ValueError("Random seed must be a whole number.") from exc


def _unique(values: list[str]) -> list[str]:
    seen: set[str] = set()
    output: list[str] = []
    for value in values:
        key = value.lower()
        if key and key not in seen:
            seen.add(key)
            output.append(value)
    return output
