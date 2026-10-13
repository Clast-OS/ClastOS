from __future__ import annotations
import math
import numpy as np
from services.workflow_vshale_endpoints import row_key, stats
from .record import UserNodeRecord
from .workflow_bindings import bind_inputs
from .workflow_scope_rows import scoped_rows
def build_workflow_request(conn, node: UserNodeRecord, scope: dict | None, config: dict) -> dict:
    inputs = bind_inputs(conn, node, scope)
    rows = scoped_rows(scope)
    return {
        "context": {"unit_system": _unit_system(conn), "source": "workflow"},
        "inputs": inputs,
        "params": _params(node, config, inputs, rows),
        "timeout_seconds": float(config.get("timeout_seconds") or 10.0),
    }
def _params(node: UserNodeRecord, config: dict, inputs: dict, rows: list[dict]) -> dict:
    params = _resolve_params(node, config, inputs, rows)
    _raise_on_divergent_zone_overrides(node, config, inputs, rows, params)
    return params
def _resolve_params(node: UserNodeRecord, config: dict, inputs: dict, rows: list[dict]) -> dict:
    params = {item.id.strip(): item.default for item in node.params}
    overrides = config.get("params") if isinstance(config.get("params"), dict) else {}
    params = {**params, **{str(k).strip(): v for k, v in overrides.items()}}
    if isinstance(config.get("method"), str) and config["method"]:
        params["method"] = config["method"]
    primary = next((row for item in node.params if (row := _row(rows, _curve(inputs, item.scope)))), _row(rows, _curve(inputs, None)))
    params = {**params, **_row_override(params, primary)}
    if isinstance(params.get("method"), str):
        for item in node.params:
            text = f"{item.id} {item.label}".lower()
            if item.type == "select" and len(item.options) > 1 and ("method" in text or "model" in text):
                params[item.id.strip()] = params["method"]
    for item in node.params:
        source_key = f"{item.id.strip()}_source"
        manual_key = f"{item.id.strip()}_manual"
        if item.type == "number" and (source_key in params or manual_key in params):
            params[item.id.strip()] = _resolve_param(params.get(source_key), params.get(manual_key), _stats(_curve(inputs, item.scope), _row(rows, _curve(inputs, item.scope))), params.get(item.id.strip()))
    return params
def _curve(inputs: dict, scope: str | None):
    key = scope[6:].strip() if isinstance(scope, str) and scope.startswith("input:") else ""
    value = inputs.get(key) if key else next((item for item in inputs.values() if _is_curve(item) or (isinstance(item, list) and item and _is_curve(item[0]))), None)
    value = value[0] if isinstance(value, list) and value else value
    return value if _is_curve(value) else None
def _is_curve(value) -> bool:
    return isinstance(value, dict) and isinstance(value.get("values"), list)
def _row(rows: list[dict], curve):
    return next((item for item in rows if curve and item.get("curve_id") == curve.get("curve_id") and item.get("well_id") == curve.get("well_id")), curve if curve else None)
def _row_override(params: dict, row) -> dict:
    patch = params.get("endpoint_overrides", {}).get(row_key(row), {}) if row and isinstance(params.get("endpoint_overrides"), dict) else {}
    return {str(k).strip(): v for k, v in patch.items()} if isinstance(patch, dict) else {}
def _raise_on_divergent_zone_overrides(node: UserNodeRecord, config: dict, inputs: dict, rows: list[dict], params: dict) -> None:
    """Fail loud when per-zone overrides cannot all apply.

    A user-node run invokes the script once with one params dict, so
    diverging per-zone endpoint overrides (one zone resolving a param
    to a different number than the well-level run uses) would otherwise
    be silently dropped. Zones that resolve identically stay silent.
    """
    raw = params.get("endpoint_overrides")
    overrides = raw if isinstance(raw, dict) else {}
    if not overrides:
        return
    primary = next((row for item in node.params if (row := _row(rows, _curve(inputs, item.scope)))), _row(rows, _curve(inputs, None)))
    if not primary:
        return
    zones = primary.get("zones") or primary.get("intervals") or []
    if len(zones) < 2:
        return
    well_id = str(primary.get("well_id") or "")
    names = {str(z.get("zone_id") or ""): str(z.get("zone_name") or z.get("zone_id") or "?") for z in zones if isinstance(z, dict)}
    keys = {f"{well_id}:{zone_id}" for zone_id in names if zone_id}
    if not any(key in overrides for key in keys):
        return
    for zone_id, zone_name in names.items():
        if not zone_id or f"{well_id}:{zone_id}" not in overrides:
            continue
        zone = next((z for z in zones if isinstance(z, dict) and str(z.get("zone_id") or "") == zone_id), None)
        zone_rows = [{**row, "zones": [zone]} if row is primary and zone is not None else row for row in rows]
        candidate = _resolve_params(node, config, inputs, zone_rows)
        for key, value in candidate.items():
            if key == "endpoint_overrides" or key not in params:
                continue
            if not _same_value(value, params[key]):
                raise ValueError(
                    f"User node {node.name!r} cannot honor per-zone endpoint overrides in one run: "
                    f"well {str(primary.get('well_name') or well_id)!r} zone {zone_name!r} resolves "
                    f"`{key}` to {value!r} but the run uses {params[key]!r}. "
                    "Select a single zone in Scope or clear the zone overrides."
                )
def _same_value(left, right) -> bool:
    if isinstance(left, float) and isinstance(right, float) and (math.isnan(left) or math.isnan(right)):
        return math.isnan(left) and math.isnan(right)
    return left == right
def _resolve_param(source, manual, current, fallback):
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
def _stats(curve, row):
    zones = (row or {}).get("zones") or (row or {}).get("intervals") or []
    values = [float(v) for d, v in zip(curve.get("depth", []), curve.get("values", []), strict=False) if curve and v is not None and (not zones or any(z.get("top_md") is not None and z.get("base_md") is not None and float(z["top_md"]) <= float(d) <= float(z["base_md"]) for z in zones))]
    return stats(np.asarray(values, dtype=float)) if values else None
def _unit_system(conn) -> str:
    row = conn.execute("SELECT unit_system FROM projects LIMIT 1").fetchone()
    return str(row[0]) if row else "m"
