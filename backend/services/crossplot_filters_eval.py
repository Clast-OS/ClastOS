import numpy as np

from .crossplot_types import FilterMeta


def coerce_bool_array(values: np.ndarray) -> np.ndarray:
    result = []
    for value in values:
        if isinstance(value, (bool, np.bool_)):
            result.append(bool(value))
        elif isinstance(value, (int, float, np.integer, np.floating)):
            result.append(value != 0)
        elif isinstance(value, str):
            result.append(value.strip().lower() in ("true", "t", "1"))
        else:
            result.append(bool(value))
    return np.array(result, dtype=bool)


def evaluate_filter_stack(filter_meta: list[FilterMeta], pass_columns: dict[str, np.ndarray], n_points: int) -> tuple[np.ndarray, list[list[str]]]:
    if n_points == 0:
        return np.array([], dtype=bool), []
    combined, matched = None, [[] for _ in range(n_points)]
    for meta in filter_meta:
        if not meta.active or (meta.column is None and meta.static_pass is None):
            continue
        passes = pass_columns.get(meta.column) if meta.column else np.full(n_points, bool(meta.static_pass), dtype=bool)
        if passes is None:
            continue
        passes = np.logical_not(passes) if meta.inverted else passes
        for index, flag in enumerate(passes):
            if flag:
                matched[index].append(meta.filter_id)
        combined = passes.copy() if combined is None else (np.logical_or(combined, passes) if meta.logic == "OR" else np.logical_and(combined, passes))
    return (combined if combined is not None else np.full(n_points, True, dtype=bool), matched)
