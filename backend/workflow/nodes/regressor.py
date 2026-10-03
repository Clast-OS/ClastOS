from __future__ import annotations

from typing import Any

from services.workflow_curve_output import save_curve_output
from services.workflow_ml import split_values
from services.workflow_model_library import get_saved_regressor_model
from services.workflow_regressor import lookup_target_measurement, predict_table, train_model
from workflow.defs import NodeDef, PortDef
from workflow.target_scope import filter_scope_for_target

TRAIN_SKILL = (
    "Train a tree regressor on scoped feature curves to predict a target curve. Inherits blind "
    "wells from the QC split plan (overridable), inherits the best algorithm from the wired "
    "Benchmark node, and records split lineage in the model package."
)
PREDICT_SKILL = "Apply a trained regressor model to scoped feature curves and write versioned prediction curves."


def _require_scope(inputs: dict[str, Any], label: str) -> dict[str, Any]:
    scope = inputs.get("scope")
    if not isinstance(scope, dict) or not (scope.get("resolved") or []) or not (scope.get("wells") or scope.get("resolved")):
        raise ValueError(
            f"Connect a Scope node to the {label} node's scope input and run the Scope module first."
        )
    return scope


def execute_train(conn, config: dict[str, Any], inputs: dict[str, Any], output_config: dict[str, Any]):
    scope = _require_scope(inputs, "Train")
    config = _inherit_benchmark_algorithm(config, inputs)
    model, summary = train_model(conn, scope, config)
    return {"model": model, "summary": summary}


def _inherit_benchmark_algorithm(config: dict[str, Any], inputs: dict[str, Any]) -> dict[str, Any]:
    """Parameter handoff: when the Train node's algorithm is unset, inherit the
    Benchmark node's best_algorithm through the wired summary edge. An explicit
    config choice always wins."""
    raw = str(config.get("algorithm") or "").strip()
    if raw:
        return config
    summary = inputs.get("benchmark")
    if isinstance(summary, dict):
        best = str(summary.get("best_algorithm") or "").strip()
        if best:
            return {**config, "algorithm": best}
    return config


def resolve_model(config: dict[str, Any], inputs: dict[str, Any]) -> dict[str, Any]:
    """Prefer the wired Train output; fall back to a saved model by id."""
    model = inputs.get("model")
    if isinstance(model, dict) and model:
        return model
    model_id = str(config.get("savedModelId") or "").strip()
    if model_id:
        record = get_saved_regressor_model(model_id)
        saved = record.get("model_json")
        if isinstance(saved, dict) and saved:
            return saved
        raise ValueError(f"Saved model '{model_id}' has no stored model payload.")
    raise ValueError(
        "No model available. Connect a Train node's model output, or pick a saved model in the Predict node."
    )


def _well_filter(scope: dict[str, Any], raw: Any) -> dict[str, Any]:
    """Restrict scope resolved rows to the selected prediction wells. Empty means all.
    Returns a filtered copy; the upstream scope output is never mutated."""
    wanted = _well_filter_ids(raw)
    if not wanted:
        return scope
    resolved = scope.get("resolved") or []
    wanted_lower = {item.lower() for item in wanted}
    kept = [
        row for row in resolved
        if isinstance(row, dict) and (
            str(row.get("well_id")) in wanted
            or str(row.get("well_id")).lower() in wanted_lower
            or str(row.get("well_name")).lower() in wanted_lower
        )
    ]
    if not kept:
        names = sorted({str(row.get("well_name") or row.get("well_id")) for row in resolved if isinstance(row, dict)})
        raise ValueError(
            f"None of the selected prediction wells [{', '.join(sorted(wanted))}] are in the scope. "
            f"Scoped wells: {', '.join(names[:12])}."
        )
    filtered = dict(scope)
    filtered["resolved"] = kept
    wells = scope.get("wells")
    if isinstance(wells, list) and wells:
        kept_ids = {str(row.get("well_id")) for row in kept}
        filtered["wells"] = [well for well in wells if isinstance(well, dict) and str(well.get("well_id")) in kept_ids]
    return filtered


def _well_filter_ids(raw: Any) -> list[str]:
    if isinstance(raw, str) and raw.strip():
        return [item.strip() for item in raw.split(",") if item.strip()]
    if isinstance(raw, list):
        return [str(item).strip() for item in raw if str(item).strip()]
    return []


def execute_predict(conn, config: dict[str, Any], inputs: dict[str, Any], output_config: dict[str, Any]):
    model = resolve_model(config, inputs)
    scope = _require_scope(inputs, "Predict")
    # Scope delivered through the model edge arrives filtered for the Train
    # node; re-filter for this node's own requirements (idempotent when the
    # scope came through a direct scope edge).
    scope = filter_scope_for_target(scope, _NodeShim("ml_predict", config))
    target = str(model.get("target") or "DT")
    scope = _well_filter(scope, config.get("predictWellIds"))
    kept, _table, predictions = predict_table(conn, scope, model, config)
    base = str(config.get("curveName") or f"{target}_PRED")
    unit = str(model.get("target_unit") or "")
    # Prefer the measurement recorded at train time; older saved models lack
    # it, so fall back to resolving it from the scope rows.
    measurement = str(model.get("target_measurement") or "").strip()
    if not measurement:
        measurement = lookup_target_measurement(scope, target)
    curves = []
    for curve in split_values(kept, predictions):
        curve.update({"curve_name": base, "unit": unit, "measurement": measurement})
        curves.append(_persist(conn, curve, {**config, "curveName": base}, output_config))
    predicted_wells = sorted({str(curve.get("well_name") or curve.get("well_id") or "") for curve in curves} - {""})
    saved_to_database = all(isinstance(curve.get("curve_id"), str) and curve["curve_id"] for curve in curves)
    result = curves[0] if len(curves) == 1 else curves
    return {
        "result": result,
        "summary": {
            "target": target,
            "predicted_curve": base,
            "unit": unit,
            "sample_count": int(len(kept)),
            "output_curve_count": len(curves),
            "predicted_wells": predicted_wells,
            "saved_to_database": saved_to_database,
            "algorithm": str(model.get("algorithm") or ""),
            "feature_names": list(model.get("feature_names") or []),
        },
    }


def _persist(conn, curve: dict[str, Any], config: dict[str, Any], output_config: dict[str, Any]):
    if not config.get("writeEnabled", True):
        return curve
    return save_curve_output(conn, curve, config, output_config)["curve_out"]


class _NodeShim:
    """Minimal node stand-in for filter_scope_for_target calls outside the runner."""

    def __init__(self, node_type: str, config: dict[str, Any]):
        self.type = node_type
        self.config = config


TRAIN_NODE = NodeDef(
    type="ml_train_regressor",
    inputs=(PortDef("scope", "scope"), PortDef("benchmark", "run_summary")),
    outputs=(PortDef("model", "model"), PortDef("summary", "run_summary")),
    default_skill=TRAIN_SKILL,
    execute=execute_train,
)

PREDICT_NODE = NodeDef(
    type="ml_predict",
    inputs=(PortDef("scope", "scope"), PortDef("model", "model")),
    outputs=(PortDef("result", "curve_float"), PortDef("summary", "run_summary")),
    default_skill=PREDICT_SKILL,
    execute=execute_predict,
)
