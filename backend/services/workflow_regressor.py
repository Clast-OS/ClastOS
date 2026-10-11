from __future__ import annotations

from typing import Any

import numpy as np

from petrophysics.prediction.regressor import (
    DEFAULT_ALGORITHM,
    SUPPORTED_ALGORITHMS,
    algorithm_capabilities,
    apply_log_transform,
    deserialize_estimator,
    fit_regressor,
    normalize_name,
    predict_regressor,
    regression_metrics,
    serialize_estimator,
    with_well_categories,
)
from services.workflow_ml import FeatureTable, build_feature_table, features_present_in_scope, measurements_for_feature


def collapse_duplicate_measurement_features(
    scope: dict[str, Any], features: list[str]
) -> tuple[list[str], dict[str, list[str]]]:
    """Merge requested features that name the same physical log.

    Wells often carry one log under different mnemonics (GR here, GR_1
    there). Listing each mnemonic as a separate feature demands one dataset
    holding all of them, which no well satisfies — yet every well holds the
    shared measurement. Features resolving to exactly one shared measurement
    collapse to that measurement name (one feature per well/dataset block,
    whichever curve instantiates it there). Features with no, empty, or
    ambiguous (multi-measurement) resolutions pass through untouched.

    Returns (collapsed features in first-appearance order, {measurement: [merged aliases]}).
    """
    canonical_of: dict[str, str] = {}
    for feature in features:
        resolved = measurements_for_feature(scope, feature)
        if len(resolved) == 1:
            canonical_of[feature] = resolved[0]
    if not canonical_of:
        return list(features), {}
    by_canonical: dict[str, list[str]] = {}
    for feature in features:
        key = canonical_of.get(feature, feature)
        group_key = key.lower()
        by_canonical.setdefault(group_key, []).append(feature)
    collapsed: list[str] = []
    merged: dict[str, list[str]] = {}
    for _key, group in by_canonical.items():
        canonical = canonical_of.get(group[0], group[0])
        if len(group) > 1:
            collapsed.append(canonical)
            merged[canonical] = list(group)
        else:
            collapsed.append(group[0])
    return collapsed, merged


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


def effective_blind_wells(scope: dict[str, Any], config: dict[str, Any]) -> tuple[list[str], str]:
    """Blind wells actually used, and where they came from.

    The QC split plan is the leak-free default: when the scope carries one
    (i.e. the scope came through a QC Audit clean_scope port), Train inherits
    split_plan.blind_wells automatically. An explicit config override wins,
    because a human asked for it.
    """
    override = blind_well_ids(config)
    if override:
        return override, "config_override"
    plan = split_plan_from_scope(scope)
    if plan:
        return [str(name) for name in plan.get("blind_wells") or []], "qc_split_plan"
    return [], "none"


def split_plan_from_scope(scope: dict[str, Any]) -> dict[str, Any] | None:
    metadata = scope.get("metadata") if isinstance(scope, dict) else None
    if isinstance(metadata, dict):
        plan = metadata.get("split_plan")
        if isinstance(plan, dict) and plan:
            return plan
    return None


def prediction_matrix(transformed: np.ndarray, cat_names: list[str], idx: np.ndarray) -> np.ndarray:
    """Slice rows for scoring, rebuilding the native-categorical well column.

    Estimators with native_categories (CatBoost) fit on object matrices whose
    last column is the well name; every scoring slice rebuilds that column
    from the same row order so columns can never drift out of alignment.
    """
    sub = transformed[idx]
    if not cat_names:
        return sub
    return with_well_categories(sub, [cat_names[i] for i in idx.tolist()])


def excluded_well_keys(scope: dict[str, Any], keep: list[str] | None = None) -> set[str]:
    """Lowercased well id/name keys the QC split plan rejected outright.

    Rejected wells leave both train and blind sides entirely: their rows never
    reach the estimator or the honest evaluation. Wells a human explicitly
    names (blindWellIds override) are kept — an explicit request wins over
    the plan, matching effective_blind_wells.
    """
    plan = split_plan_from_scope(scope)
    if not plan:
        return set()
    keep_lower = {str(item).lower() for item in keep or []}
    keys: set[str] = set()
    for entry in plan.get("excluded") or []:
        if not isinstance(entry, dict):
            continue
        names = [str(raw).lower() for raw in (entry.get("well_id"), entry.get("well_name")) if raw]
        if any(name in keep_lower for name in names):
            continue
        keys.update(names)
    return keys


def sample_mask_from_scope(scope: dict[str, Any]) -> list[dict[str, Any]]:
    """Level 2 mask (exclude_depths per curve) shipped in the QC split plan."""
    plan = split_plan_from_scope(scope)
    if not plan:
        return []
    mask = plan.get("masked_intervals")
    return [entry for entry in mask if isinstance(entry, dict)] if isinstance(mask, list) else []


def well_indicators_enabled(config: dict[str, Any]) -> bool:
    """One-hot well columns appended after the curve features, so linear
    models learn one shared slope plus one baseline per well instead of
    averaging contradictory wells into a single intercept."""
    raw = config.get("wellIndicators")
    if isinstance(raw, str):
        return raw.strip().lower() not in {"", "false", "0", "no", "off"}
    return bool(raw)


def with_well_indicators(
    matrix: np.ndarray, rows: list, well_order: list[str] | None = None
) -> tuple[np.ndarray, list[str]]:
    """Append one-hot well columns (never log-transformed) to a transformed
    feature matrix. Column order is the sorted well names unless an explicit
    order is given (model bundles pin the train-time order so Predict
    rebuilds identical columns; unseen wells encode as all zeros)."""
    if well_order is None:
        seen: dict[str, None] = {}
        for row in rows:
            name = str(row.well_name or row.well_id)
            if name.lower() not in {key.lower() for key in seen}:
                seen[name] = None
        well_order = sorted(seen)
    lowered = [name.lower() for name in well_order]
    block = np.zeros((len(rows), len(well_order)), dtype=float)
    for i, row in enumerate(rows):
        key = str(row.well_name or row.well_id).lower()
        if key in lowered:
            block[i, lowered.index(key)] = 1.0
    base = np.asarray(matrix, dtype=float)
    if base.size == 0:
        return block, list(well_order)
    return np.hstack([base, block]), list(well_order)


def validate_split_plan_consistency(scope: dict[str, Any]) -> None:
    """Load-bearing check for the QC train_limits report.

    Outlier detection is per-curve plus config/seeded thresholds, so blind
    wells cannot influence train curves' flags by construction — and this
    check closes the remaining hole: when a scope carries both a split plan
    and train limits (i.e. it came through a QC clean_scope port), the limits
    must describe exactly the plan's train wells. A mismatch means a stale or
    hand-edited plan, and fitting on it would silently break the train-only
    guarantee — refuse instead. Scopes without limits (raw scopes, older
    plans) stay valid.
    """
    plan = split_plan_from_scope(scope)
    if not plan:
        return
    metadata = scope.get("metadata") if isinstance(scope, dict) else None
    limits = metadata.get("train_limits") if isinstance(metadata, dict) else None
    if not isinstance(limits, dict) or not limits:
        return
    plan_train = {str(name).lower() for name in plan.get("train_wells") or []}
    limits_wells = {str(name).lower() for name in limits.get("well_names") or []}
    if plan_train != limits_wells:
        raise ValueError(
            "QC split plan and train limits disagree on the train wells "
            f"(plan: {sorted(plan_train)}; limits: {sorted(limits_wells)}). "
            "Re-run the QC Audit node so both ride the same clean_scope."
        )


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


def _log_flags_with_merged_aliases(
    config: dict[str, Any],
    pre_collapse: list[str],
    features: list[str],
    merged: dict[str, list[str]],
) -> list[bool]:
    """Log-transform flags that survive the same-log collapse: a collapsed
    feature is transformed when the user named it or any merged-away alias
    (e.g. logFeatures RD still hits the deep_resistivity it merged into)."""
    per_name = dict(zip([normalize_name(name) for name in pre_collapse], log_feature_flags(config, pre_collapse)))
    output: list[bool] = []
    for name in features:
        members = merged.get(name, [name])
        output.append(any(per_name.get(normalize_name(member), False) for member in members))
    return output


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


def scope_default_features(scope: dict[str, Any], target: str) -> list[str]:
    """Inherit mode: every Scope requirement minus the target, preserving order.

    Lets Train/Benchmark run with empty featureMeasurements so the curve list
    is picked once in Scope instead of re-typed per node. Falls back to the
    distinct resolved measurements when the scope carries no requirements
    (whole-database selection scope)."""
    banned = normalize_name(target)
    seen: set[str] = set()
    output: list[str] = []
    requirements = [item for item in scope.get("requirements") or [] if isinstance(item, dict) and item.get("value")]
    for item in requirements:
        value = str(item["value"]).strip()
        if not value or normalize_name(value) == banned or normalize_name(value) in seen:
            continue
        seen.add(normalize_name(value))
        output.append(value)
    # Requirements present but all excluded (e.g. target-only scope): stay
    # empty so the caller fails cleanly instead of inventing a feature.
    if requirements:
        return output
    for row in scope.get("resolved") or []:
        if not isinstance(row, dict):
            continue
        value = str(row.get("measurement") or row.get("curve_name") or "").strip()
        if not value or normalize_name(value) == banned or normalize_name(value) in seen:
            continue
        seen.add(normalize_name(value))
        output.append(value)
    return output


def build_labeled_table(
    conn, scope: dict[str, Any], features: list[str], target: str, tolerance: float,
    exclude_depths: list[dict[str, Any]] | None = None,
) -> tuple[FeatureTable, int]:
    """Feature matrix with the target as the last column, plus how many rows
    the QC exclude_depths mask removed. Rows without a target are dropped.
    QC masks are applied here — explicitly, and now counted, not silent."""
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
    if not exclude_depths:
        return ordered, 0
    before = len(ordered.rows)
    masked = _apply_sample_mask(ordered, exclude_depths)
    return masked, before - len(masked.rows)


def _apply_sample_mask(table: FeatureTable, exclude_depths: list[dict[str, Any]]) -> FeatureTable:
    """Level 2 sample mask: drop rows whose (well, depth) any QC-masked curve
    flags. The row could carry a masked sample through any feature column, so
    the depth match alone decides. Applied at table build so masked depths
    never reach the estimator."""
    masked_depths: dict[str, set[float]] = {}
    for entry in exclude_depths:
        well_key = str(entry.get("well_id") or "").lower()
        depths = masked_depths.setdefault(well_key, set())
        depths.update(round(float(depth), 3) for depth in entry.get("exclude_depths") or [])
    keep: list[bool] = []
    for row in table.rows:
        blocked = masked_depths.get(str(row.well_id).lower(), set())
        keep.append(round(float(row.depth), 3) not in blocked)
    if all(keep):
        return table
    matrix = table.matrix[np.array(keep, dtype=bool)]
    rows = [row for row, ok in zip(table.rows, keep) if ok]
    return FeatureTable(feature_names=table.feature_names, rows=rows, matrix=matrix)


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


def quantile_level(config: dict[str, Any]) -> float | None:
    """Optional pinball quantile for HistGradientBoosting ('0.1'/'0.5'/'0.9').
    Empty means squared-error point fit (the legacy hgb_p* aliases carry their
    own quantile)."""
    raw = config.get("quantile")
    text = str(raw).strip() if raw is not None else ""
    if not text:
        return None
    try:
        level = float(text)
    except ValueError as exc:
        raise ValueError("Quantile must be a number between 0 and 1 (e.g. 0.1, 0.5, 0.9).") from exc
    if not 0.0 < level < 1.0:
        raise ValueError("Quantile must be between 0 and 1 (exclusive).")
    return level


def train_model(conn, scope: dict[str, Any], config: dict[str, Any]) -> tuple[dict[str, Any], dict[str, Any]]:
    """Fit on target-bearing rows, hold out blind wells, return (model, summary)."""
    features = train_features(config)
    target = train_target(config)
    if not features:
        # Inherit mode: pick once in Scope, train on everything minus target.
        features = scope_default_features(scope, target)
    if not features:
        raise ValueError(
            "No features selected. Pick feature measurements in the Train node "
            "(“Use scope curves”) so the scope resolves them."
        )
    # The scope is the source of truth: only resolved features are requested.
    # Anything else (stale defaults included) is skipped and reported.
    requested_features = list(features)
    resolvable = features_present_in_scope(scope, features)
    dropped = [name for name in features if name.lower() not in {item.lower() for item in resolvable}]
    if not resolvable:
        raise ValueError(
            f"None of [{', '.join(features)}] resolve in the scope. "
            "Pick feature measurements the scoped wells actually hold."
        )
    features = resolvable
    # Same-log collapse: GR + GR_1 (one measurement, different mnemonics per
    # well) become a single gamma_ray feature instead of an impossible
    # conjunction. Reported merges are explicit, never silent.
    features, merged_features = collapse_duplicate_measurement_features(scope, features)
    algorithm = str(config.get("algorithm") or DEFAULT_ALGORITHM).strip().lower()
    if algorithm not in SUPPORTED_ALGORITHMS:
        raise ValueError(f"Algorithm must be one of: {', '.join(SUPPORTED_ALGORITHMS)}.")
    random_state = _random_state(config)
    tolerance = depth_tolerance(config)
    bounds = target_bounds(config)
    validate_split_plan_consistency(scope)

    table, masked_sample_count = build_labeled_table(
        conn, scope, features, target, tolerance,
        exclude_depths=sample_mask_from_scope(scope),
    )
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

    flags = _log_flags_with_merged_aliases(config, resolvable, features, merged_features)
    transformed = apply_log_transform(matrix[:, :-1], flags)
    usable = np.isfinite(transformed).all(axis=1)
    if int(usable.sum()) < 2:
        raise ValueError(
            f"Need at least 2 training rows for '{target}' after log transforms. "
            "Check for non-positive resistivity values or widen the scope."
        )
    transformed, y_all = transformed[usable], matrix[usable, -1]
    rows = [row for row, keep in zip(rows, usable) if keep]

    requested_blinds, blind_source = effective_blind_wells(scope, config)
    # QC-rejected wells leave both sides entirely; an explicit human blind
    # override reinstates the named wells for honest evaluation.
    excluded = excluded_well_keys(scope, requested_blinds if blind_source == "config_override" else [])
    excluded_sample_count = 0
    if excluded:
        kept = [
            str(row.well_id).lower() not in excluded
            and str(row.well_name or "").lower() not in excluded
            for row in rows
        ]
        excluded_sample_count = int(len(rows) - sum(kept))
        if not any(kept):
            raise ValueError(_all_wells_excluded_message(scope))
        keep_mask = np.array(kept, dtype=bool)
        transformed, y_all = transformed[keep_mask], y_all[keep_mask]
        rows = [row for row, keep in zip(rows, kept) if keep]

    train_idx, blind_idx, matched, unmatched = split_blind_indices(rows, requested_blinds)
    if requested_blinds and unmatched:
        raise ValueError(
            f"Blind well(s) not found in the scope: {', '.join(unmatched)}. "
            "Use well names or ids from the scoped wells."
        )
    if train_idx.size < 2:
        raise ValueError(_starved_train_message(
            labeled_total=len(table.rows) + masked_sample_count,
            masked=masked_sample_count,
            excluded=excluded_sample_count,
            blind_names=sorted({str(rows[i].well_name or rows[i].well_id) for i in blind_idx.tolist()}),
            blind_count=int(blind_idx.size),
            train_count=int(train_idx.size),
            scope=scope,
        ))

    caps = algorithm_capabilities(algorithm)
    use_indicators = well_indicators_enabled(config) and bool(caps.get("uses_indicators", True))
    indicator_wells: list[str] = []
    if use_indicators:
        transformed, indicator_wells = with_well_indicators(transformed, rows)
    native_cats = bool(caps.get("native_categories", False))
    cat_names = [str(row.well_name or row.well_id) for row in rows] if native_cats else []

    estimator = fit_regressor(
        transformed[train_idx], y_all[train_idx], algorithm, random_state,
        feature_names=features, log_flags=flags,
        cat_values=[cat_names[i] for i in train_idx.tolist()] if native_cats else None,
        quantile=quantile_level(config),
    )
    if blind_idx.size:
        scored = regression_metrics(y_all[blind_idx], predict_regressor(estimator, prediction_matrix(transformed, cat_names, blind_idx)))
        resubstitution = False
        blind_wells = sorted({str(rows[i].well_name or rows[i].well_id) for i in blind_idx.tolist()})
    else:
        scored = regression_metrics(y_all[train_idx], predict_regressor(estimator, prediction_matrix(transformed, cat_names, train_idx)))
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
        "well_indicators": {"wells": indicator_wells} if use_indicators else None,
        "native_categories": native_cats,
        "lineage": _model_lineage(scope, config, {
            "algorithm": algorithm,
            "blind_source": blind_source,
            "blind_wells": blind_wells,
            "dropped_features": dropped,
            "merged_features": merged_features,
            "masked_sample_count": int(masked_sample_count),
            "excluded_sample_count": excluded_sample_count,
            "well_indicators": indicator_wells,
        }),
    }
    summary = {
        "algorithm": algorithm,
        "feature_names": features,
        "requested_features": requested_features,
        "dropped_features": dropped,
        "merged_features": merged_features,
        "target": target,
        "train_sample_count": int(train_idx.size),
        "blind_sample_count": int(blind_idx.size),
        "excluded_sample_count": int(excluded_sample_count),
        "blind_wells": blind_wells,
        "blind_well_source": blind_source,
        "resubstitution": resubstitution,
        **scored,
    }
    return model, summary


def _model_lineage(scope: dict[str, Any], config: dict[str, Any], extras: dict[str, Any]) -> dict[str, Any]:
    """Lineage block appended to the final model package: which QC plan, what
    was excluded and why, and the split configuration the model was trained
    under. Saved models carry this forward so every prediction is auditable."""
    plan = split_plan_from_scope(scope)
    lineage: dict[str, Any] = {
        "qc_plan_id": str(plan.get("plan_id") or "") if plan else "",
        "split": {
            "train_wells": list(plan.get("train_wells") or []) if plan else [],
            "blind_wells": list(plan.get("blind_wells") or []) if plan else [],
            "excluded": list(plan.get("excluded") or []) if plan else [],
            "blind_well_source": extras.get("blind_source", "none"),
        },
        "excluded_reasons": {
            str(entry.get("well_name") or entry.get("well_id")): list(entry.get("reasons") or [])
            for entry in (plan.get("excluded") or [])
            if isinstance(entry, dict)
        } if plan else {},
        "masked_intervals": sample_mask_from_scope(scope),
        "masked_sample_count": extras.get("masked_sample_count", 0),
        "excluded_sample_count": extras.get("excluded_sample_count", 0),
        "well_indicator_wells": list(extras.get("well_indicators") or []),
        "dropped_features": list(extras.get("dropped_features") or []),
        "merged_features": dict(extras.get("merged_features") or {}),
        "algorithm": str(extras.get("algorithm") or ""),
    }
    random_state = config.get("randomState")
    if random_state is not None:
        lineage["split"]["random_state"] = random_state
    return lineage


def _all_wells_excluded_message(scope: dict[str, Any]) -> str:
    """Actionable refusal when the QC plan leaves nothing trainable: name the
    wells and reasons, then list the remedies that actually work. Note a blind
    override alone cannot help here — it would only move a well to the blind
    side while train stays empty — so it is deliberately not suggested."""
    plan = split_plan_from_scope(scope)
    details: list[str] = []
    if plan:
        for entry in plan.get("excluded") or []:
            if not isinstance(entry, dict):
                continue
            name = str(entry.get("well_name") or entry.get("well_id") or "?")
            reasons = ", ".join(str(r) for r in entry.get("reasons") or []) or "no reason recorded"
            details.append(f"{name} ({reasons})")
    who = "; ".join(details) if details else "no excluded wells recorded"
    return (
        "The QC split plan excluded every scoped well, so no trainable rows remain. "
        f"Excluded: {who}. "
        "Add clean wells to the Scope, relax the QC Audit outlier or plausible-range "
        "settings and re-run it, or scope the worst wells out entirely."
    )


def _starved_train_message(
    *, labeled_total: int, masked: int, excluded: int,
    blind_names: list[str], blind_count: int, train_count: int,
    scope: dict[str, Any] | None = None,
) -> str:
    """Actionable refusal when fewer than 2 rows remain for fitting: show
    exactly where every labeled row went, then suggest the remedy matching
    the dominant loss. Falling back to blind rows is never an option — that
    would silently train on the honest-evaluation set."""
    breakdown = (
        f"Only {train_count} training row(s) remain outside the blind wells; need at least 2. "
        f"Labeled table held {labeled_total} rows "
        f"({masked} QC-masked, {excluded} in QC-excluded wells); "
    )
    if blind_names:
        breakdown += f"{blind_count} rows are held blind in [{', '.join(blind_names)}]. "
    else:
        breakdown += "No rows are held blind. "
    if excluded:
        breakdown += f"Excluded wells: [{_excluded_well_names(scope)}]. "
    if labeled_total < 2:
        remedy = (
            "Almost nothing aligned into the table: check the Scope depth range, "
            "widen Depth tolerance, or confirm the features share one dataset per well."
        )
    elif excluded >= blind_count and excluded >= masked and excluded > 0:
        remedy = (
            "QC exclusions ate the train side: open the QC Audit report, find why "
            "those wells were rejected (often a plausible-range mismatch), relax "
            "the QC Audit outlier or plausible-range settings and re-run it, "
            "or scope more clean wells."
        )
    elif blind_count and train_count < 2:
        remedy = (
            "The blind holdout is starving the fit: scope more wells, or narrow "
            "blindWellIds so at least 2 rows stay in train."
        )
    elif masked >= excluded and masked >= blind_count and masked > 0:
        remedy = (
            "The QC sample mask ate the train side: relax the QC Audit outlier "
            "settings and re-run it, or scope more wells."
        )
    else:
        remedy = "Scope more wells so at least 2 rows stay outside the blind set."
    return breakdown + remedy


def _excluded_well_names(scope: dict[str, Any] | None) -> str:
    plan = split_plan_from_scope(scope) if scope else None
    if not plan:
        return "?"
    names = [
        str(entry.get("well_name") or entry.get("well_id") or "?")
        for entry in plan.get("excluded") or []
        if isinstance(entry, dict)
    ]
    return ", ".join(names) if names else "?"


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
    mask = sample_mask_from_scope(scope)
    if mask:
        table = _apply_sample_mask(table, mask)
    transformed = apply_log_transform(table.matrix, flags)
    indicator_block = model.get("well_indicators")
    indicator_wells = (
        [str(item) for item in indicator_block.get("wells", [])]
        if isinstance(indicator_block, dict)
        else []
    )
    if indicator_wells:
        transformed, _ = with_well_indicators(transformed, list(table.rows), indicator_wells)
    usable = np.isfinite(transformed).all(axis=1)
    if not bool(usable.any()):
        raise ValueError("No complete feature rows to predict on. Check the scope and missing-values policy.")
    estimator = deserialize_estimator(model["estimator"])
    if model.get("native_categories"):
        scored = with_well_categories(
            transformed, [str(row.well_name or row.well_id) for row in table.rows]
        )[usable]
    else:
        scored = transformed[usable]
    predictions = predict_regressor(estimator, scored)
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
