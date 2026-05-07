from __future__ import annotations

import numpy as np

from services.workflow_vshale_endpoints import row_key, stats

from .record import UserNodeRecord
from .workflow_bindings import bind_inputs


def build_workflow_request(conn, node: UserNodeRecord, scope: dict | None, config: dict) -> dict:
    inputs = bind_inputs(conn, node, scope)
    return {
        "context": {"unit_system": _unit_system(conn), "source": "workflow"},
        "inputs": inputs,
        "params": _params(node, config, inputs),
        "timeout_seconds": float(config.get("timeout_seconds") or 10.0),
    }


def _params(node: UserNodeRecord, config: dict, inputs: dict) -> dict:
    params = {item.id.strip(): item.default for item in node.params}
    overrides = config.get("params") if isinstance(config.get("params"), dict) else {}
    params = {**params, **{str(k).strip(): v for k, v in overrides.items()}}
    if isinstance(config.get("method"), str) and config["method"]:
        params["method"] = config["method"]
    params = {**params, **_row_override(params, _primary_curve(node, inputs))}
    if isinstance(params.get("method"), str):
        for item in node.params:
            text = f"{item.id} {item.label}".lower()
            if item.type == "select" and len(item.options) > 1 and ("method" in text or "model" in text):
                params[item.id.strip()] = params["method"]
    for item in node.params:
        source_key = f"{item.id.strip()}_source"
        manual_key = f"{item.id.strip()}_manual"
        if item.type == "number" and (source_key in params or manual_key in params):
            params[item.id.strip()] = _resolve_param(params.get(source_key), params.get(manual_key), _curve(inputs, item.scope), params.get(item.id.strip()))
    return params


def _primary_curve(node: UserNodeRecord, inputs: dict):
    return next((_curve(inputs, item.scope) for item in node.params if _curve(inputs, item.scope)), _curve(inputs, None))


def _curve(inputs: dict, scope: str | None):
    key = scope[6:].strip() if isinstance(scope, str) and scope.startswith("input:") else ""
    value = inputs.get(key) if key else next((item for item in inputs.values() if _is_curve(item) or (isinstance(item, list) and item and _is_curve(item[0]))), None)
    value = value[0] if isinstance(value, list) and value else value
    return value if _is_curve(value) else None


def _is_curve(value) -> bool:
    return isinstance(value, dict) and isinstance(value.get("values"), list)


def _row_override(params: dict, curve) -> dict:
    patch = params.get("endpoint_overrides", {}).get(row_key(curve), {}) if curve and isinstance(params.get("endpoint_overrides"), dict) else {}
    return {str(k).strip(): v for k, v in patch.items()} if isinstance(patch, dict) else {}


def _resolve_param(source, manual, curve, fallback):
    current = stats(np.asarray(curve.get("values", []), dtype=float)) if curve else None
    selected = str(source or ("manual" if isinstance(fallback, (int, float)) else "p5"))
    if selected == "manual":
        base = manual if manual is not None else fallback
        return float(base) if isinstance(base, (int, float)) else base
    if selected == "default_10":
        return 10.0
    if selected == "default_150":
        return 150.0
    key = {"global_p5": "p5", "global_p95": "p95"}.get(selected, selected)
    return float(current[key]) if current and key in current else fallback


def _unit_system(conn) -> str:
    row = conn.execute("SELECT unit_system FROM projects LIMIT 1").fetchone()
    return str(row[0]) if row else "m"
