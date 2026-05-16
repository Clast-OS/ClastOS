from __future__ import annotations


def endpoint_params(capability: dict, policy: dict) -> dict:
    if (policy or {}).get("endpoint_policy") != "min_max_per_zone":
        return {}
    params = {}
    for item in capability.get("params", []):
        param_id = str(item.get("id") or "")
        if not item.get("scope") or item.get("type") != "number":
            continue
        source = _source(param_id, str(item.get("label") or ""))
        if source:
            params[f"{param_id}_source"] = source
    return params


def _source(param_id: str, label: str) -> str | None:
    text = f"{param_id} {label}".lower()
    if any(word in text for word in ("clean", "min", "low")):
        return "min_value"
    if any(word in text for word in ("shale", "max", "high")):
        return "max_value"
    return None
