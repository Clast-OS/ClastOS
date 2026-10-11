from __future__ import annotations

from collections import Counter, defaultdict
from dataclasses import dataclass
from typing import Any

import numpy as np

# sklearn imports live inside fit_pca/fit_clusters: importing them here adds
# ~150MB (sklearn + scipy + pandas + pyarrow) to every backend boot and every
# test worker, while clustering/PCA only run on explicit node execution.


# Example feature suite for placeholders/docs only. Generic ML nodes are
# agnostic: Scope defines the required inputs. Never use this as a fallback
# that silently demands resistivity.
EXAMPLE_FEATURES = ["gamma_ray", "bulk_density", "neutron_porosity", "deep_resistivity"]

# Backwards-compat alias (no longer used as a fallback).
DEFAULT_FEATURES = EXAMPLE_FEATURES


@dataclass(frozen=True)
class SampleRow:
    block_key: tuple[str, str]
    well_id: str
    well_name: str
    dataset_id: str
    source_curve_id: str
    depth: float


@dataclass(frozen=True)
class FeatureTable:
    feature_names: list[str]
    rows: list[SampleRow]
    matrix: np.ndarray


def build_feature_table(conn, scope: dict[str, Any], config: dict[str, Any]) -> FeatureTable:
    requirements = feature_requirements(config, scope)
    resolved = scope.get("resolved") or []
    if not resolved:
        raise ValueError("Machine Learning nodes require a Scope Oracle output.")
    if not requirements:
        raise ValueError(
            "No features selected. Pick feature measurements in the node config "
            "or Scope requirements so the scope resolves them."
        )
    rows: list[SampleRow] = []
    matrices: list[np.ndarray] = []
    gaps: list[str] = []
    empty_aligned = 0
    for block_rows in _group_rows(resolved).values():
        selected = [_select_feature_row(block_rows, feature) for feature in requirements]
        if any(row is None for row in selected):
            gaps.append(_gap_label(block_rows, requirements, selected))
            continue
        depths, values = _aligned_values(conn, selected, float(config.get("depthTolerance") or 0.01))
        if not len(depths):
            empty_aligned += 1
            continue
        mask = _zone_mask(depths, selected[0].get("zones") or [])
        if mask.any():
            depths = depths[mask]
            values = values[mask]
        first = selected[0]
        block_key = (str(first["well_id"]), str(first["dataset_id"]))
        rows.extend(
            SampleRow(
                block_key=block_key,
                well_id=str(first["well_id"]),
                well_name=str(first.get("well_name") or ""),
                dataset_id=str(first["dataset_id"]),
                source_curve_id=str(first["curve_id"]),
                depth=float(depth),
            )
            for depth in depths
        )
        matrices.append(values)
    if not matrices:
        raise ValueError(_no_complete_sets_message(requirements, gaps, empty_aligned))
    matrix = np.vstack(matrices)
    matrix, rows = _resolve_missing(matrix, rows, str(config.get("missingPolicy") or "drop"))
    if matrix.shape[0] < 2:
        raise ValueError(
            "Fewer than 2 rows survived alignment. Curves may share no depths "
            "within tolerance (widen Depth tolerance) or rows may be incomplete "
            "(\"Fill with feature mean\" keeps partial rows)."
        )
    return FeatureTable(feature_names=requirements, rows=rows, matrix=matrix)


def feature_requirements(config: dict[str, Any], scope: dict[str, Any]) -> list[str]:
    raw = config.get("featureMeasurements")
    if isinstance(raw, str) and raw.strip():
        values = [_feature_value(item.strip()) for item in raw.split(",") if item.strip()]
    else:
        values = [
            str(item.get("value"))
            for item in scope.get("requirements") or []
            if isinstance(item, dict) and item.get("value")
        ]
    # Agnostic: no hardcoded fallback. Scope defines required inputs;
    # only specialized nodes (vshale, user nodes) declare their own priors.
    return _unique(values)


def _feature_value(value: str) -> str:
    if value.startswith("measurement:") or value.startswith("mnemonic:"):
        return value.split(":", 1)[1]
    return value


def standardize_matrix(matrix: np.ndarray, enabled: bool) -> tuple[np.ndarray, list[float], list[float]]:
    if not enabled:
        return matrix, [0.0] * matrix.shape[1], [1.0] * matrix.shape[1]
    mean = np.nanmean(matrix, axis=0)
    scale = np.nanstd(matrix, axis=0)
    scale = np.where(scale > 0, scale, 1.0)
    return (matrix - mean) / scale, mean.tolist(), scale.tolist()


def split_values(rows: list[SampleRow], values: np.ndarray) -> list[dict[str, Any]]:
    by_block: dict[tuple[str, str], dict[str, Any]] = {}
    for row, value in zip(rows, values):
        block = by_block.setdefault(row.block_key, {
            "well_id": row.well_id,
            "well_name": row.well_name,
            "dataset_id": row.dataset_id,
            "source_curve_id": row.source_curve_id,
            "depth": [],
            "value": [],
        })
        block["depth"].append(row.depth)
        block["value"].append(float(value) if np.isfinite(value) else np.nan)
    return list(by_block.values())


def fit_pca(table: FeatureTable, config: dict[str, Any]) -> dict[str, Any]:
    from sklearn.decomposition import PCA

    matrix, mean, scale = standardize_matrix(table.matrix, bool(config.get("standardize", True)))
    count = _bounded_count(config.get("nComponents"), 2, min(matrix.shape))
    model = PCA(n_components=count)
    transformed = model.fit_transform(matrix)
    return {
        "scores": transformed,
        "model": {
            "algorithm": "pca",
            "feature_names": table.feature_names,
            "components": model.components_.tolist(),
            "explained_variance_ratio": model.explained_variance_ratio_.tolist(),
            "mean": mean,
            "scale": scale,
            "n_samples": int(matrix.shape[0]),
        },
    }


def fit_clusters(table: FeatureTable, config: dict[str, Any]) -> dict[str, Any]:
    from sklearn.cluster import AgglomerativeClustering, DBSCAN, KMeans
    from sklearn.mixture import GaussianMixture

    matrix, mean, scale = standardize_matrix(table.matrix, bool(config.get("standardize", True)))
    algorithm = str(config.get("algorithm") or "kmeans")
    labels: np.ndarray
    model_info: dict[str, Any] = {"algorithm": algorithm}
    if algorithm == "dbscan":
        eps = _positive_float(config.get("eps"), 0.5)
        min_samples = max(1, int(config.get("minSamples") or 5))
        labels = DBSCAN(eps=eps, min_samples=min_samples).fit_predict(matrix)
        model_info["params"] = {"eps": eps, "min_samples": min_samples}
    elif algorithm == "gaussian_mixture":
        count = _bounded_count(config.get("nClusters"), 4, matrix.shape[0])
        model = GaussianMixture(n_components=count, random_state=_random_state(config))
        labels = model.fit_predict(matrix)
        model_info.update({"params": {"n_clusters": count}, "centers": model.means_.tolist()})
    elif algorithm == "agglomerative":
        count = _bounded_count(config.get("nClusters"), 4, matrix.shape[0])
        labels = AgglomerativeClustering(n_clusters=count).fit_predict(matrix)
        model_info["params"] = {"n_clusters": count}
    else:
        count = _bounded_count(config.get("nClusters"), 4, matrix.shape[0])
        model = KMeans(n_clusters=count, random_state=_random_state(config), n_init=10)
        labels = model.fit_predict(matrix)
        model_info.update({"params": {"n_clusters": count}, "centers": model.cluster_centers_.tolist()})
    return {
        "labels": labels.astype(float),
        "model": {
            **model_info,
            "feature_names": table.feature_names,
            "mean": mean,
            "scale": scale,
            "n_samples": int(matrix.shape[0]),
            "cluster_counts": {str(k): int(v) for k, v in Counter(labels.tolist()).items()},
        },
    }


def _group_rows(rows: list[dict[str, Any]]) -> dict[tuple[str, str], list[dict[str, Any]]]:
    groups: dict[tuple[str, str], list[dict[str, Any]]] = defaultdict(list)
    for row in rows:
        groups[(str(row.get("well_id")), str(row.get("dataset_id")))].append(row)
    return groups


def _select_feature_row(rows: list[dict[str, Any]], feature: str) -> dict[str, Any] | None:
    target = feature.lower()
    for row in rows:
        requirement = row.get("requirement")
        if isinstance(requirement, dict) and str(requirement.get("value") or "").lower() == target:
            return row
    for row in rows:
        if str(row.get("measurement") or "").lower() == target:
            return row
        if str(row.get("curve_name") or "").lower() == target:
            return row
    return None


def _aligned_values(conn, rows: list[dict[str, Any]], tolerance: float) -> tuple[np.ndarray, np.ndarray]:
    curves = [_curve_data(conn, str(row["curve_id"])) for row in rows]
    depths = curves[0][0]
    values = np.column_stack([_nearest_values(depths, curve_depths, curve_values, tolerance) for curve_depths, curve_values in curves])
    return depths, values


def _curve_data(conn, curve_id: str) -> tuple[np.ndarray, np.ndarray]:
    rows = conn.execute(
        "SELECT depth, value, quality_flag FROM curve_data WHERE curve_id = ? ORDER BY depth",
        [curve_id],
    ).fetchall()
    depths = np.array([row[0] for row in rows], dtype=float)
    values = np.array([row[1] if row[2] < 3 and row[1] is not None else np.nan for row in rows], dtype=float)
    return depths, values


def _nearest_values(target_depths: np.ndarray, depths: np.ndarray, values: np.ndarray, tolerance: float) -> np.ndarray:
    if not len(depths):
        return np.full(len(target_depths), np.nan)
    indices = np.searchsorted(depths, target_depths)
    output = np.full(len(target_depths), np.nan)
    for i, depth in enumerate(target_depths):
        candidates = []
        if indices[i] < len(depths):
            candidates.append(indices[i])
        if indices[i] > 0:
            candidates.append(indices[i] - 1)
        if not candidates:
            continue
        best = min(candidates, key=lambda idx: abs(depths[idx] - depth))
        if abs(depths[best] - depth) <= tolerance:
            output[i] = values[best]
    return output


def _zone_mask(depths: np.ndarray, zones: list[dict[str, Any]]) -> np.ndarray:
    if not zones:
        return np.zeros(len(depths), dtype=bool)
    mask = np.zeros(len(depths), dtype=bool)
    for zone in zones:
        mask |= (depths >= float(zone["top_md"])) & (depths <= float(zone["base_md"]))
    return mask


def _resolve_missing(matrix: np.ndarray, rows: list[SampleRow], policy: str) -> tuple[np.ndarray, list[SampleRow]]:
    if policy == "mean":
        means = np.nanmean(matrix, axis=0)
        if np.any(~np.isfinite(means)):
            raise ValueError("At least one selected feature has no valid samples.")
        return np.where(np.isfinite(matrix), matrix, means), rows
    mask = np.isfinite(matrix).all(axis=1)
    return matrix[mask], [row for row, keep in zip(rows, mask) if keep]


def _bounded_count(value: Any, fallback: int, maximum: int) -> int:
    return max(1, min(int(value or fallback), maximum))


def _positive_float(value: Any, fallback: float) -> float:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return fallback
    return number if number > 0 else fallback


def _random_state(config: dict[str, Any]) -> int:
    return int(config.get("randomState") or 42)


def _unique(values: list[str]) -> list[str]:
    seen: set[str] = set()
    output: list[str] = []
    for value in values:
        key = value.lower()
        if key and key not in seen:
            seen.add(key)
            output.append(value)
    return output


def features_present_in_scope(scope: dict[str, Any], features: list[str]) -> list[str]:
    """Requested features matching at least one scope row in any well/dataset block."""
    resolved = scope.get("resolved") or []
    if not resolved:
        return []
    groups = _group_rows(resolved)
    present: list[str] = []
    for feature in features:
        if any(_select_feature_row(block, feature) is not None for block in groups.values()):
            present.append(feature)
    return present


def measurements_for_feature(scope: dict[str, Any], feature: str) -> list[str]:
    """Distinct non-empty measurements of the scope rows matching a requested
    feature name in any well/dataset block (order of first appearance).

    Powers the same-log collapse: wells often carry one physical log under
    different mnemonics (GR here, GR_1 there), and both names resolve to
    rows carrying the same measurement."""
    resolved = scope.get("resolved") or []
    if not resolved:
        return []
    seen: set[str] = set()
    output: list[str] = []
    for block in _group_rows(resolved).values():
        row = _select_feature_row(block, feature)
        if row is None:
            continue
        measurement = str(row.get("measurement") or "").strip()
        if measurement and measurement.lower() not in seen:
            seen.add(measurement.lower())
            output.append(measurement)
    return output


def _gap_label(
    block_rows: list[dict[str, Any]], requirements: list[str], selected: list[dict[str, Any] | None]
) -> str:
    first = block_rows[0] if block_rows else {}
    well = str(first.get("well_name") or first.get("well_id") or "?")
    dataset = str(first.get("dataset_name") or "?")
    missing = sorted({name for name, row in zip(requirements, selected) if row is None})
    return f"{well} / {dataset} is missing [{', '.join(missing)}]"


def _no_complete_sets_message(requirements: list[str], gaps: list[str], empty_aligned: int) -> str:
    wanted = ", ".join(requirements)
    hint = (
        "Features must share one dataset within each well — "
        "check the Scope dataset filter and curve picks. "
        "If wells use different mnemonics for the same log (e.g. GR here, "
        "GR_1 there), list the measurement name once (e.g. gamma_ray) in "
        "Train/Benchmark features instead of each mnemonic."
    )
    if gaps:
        shown = "; ".join(gaps[:4])
        extra = f" (+{len(gaps) - 4} more)" if len(gaps) > 4 else ""
        return f"No well/dataset holds all of [{wanted}]. {shown}{extra}. {hint}"
    if empty_aligned:
        return (
            f"Curves for [{wanted}] resolve but share no depths within tolerance. "
            "Widen Depth tolerance or check the depth ranges."
        )
    return (
        f"Scope did not contain complete feature-curve sets for [{wanted}]. "
        "Check the Scope dataset filter and curve picks."
    )
