from __future__ import annotations


def builtin_capability(node_ref: str) -> dict | None:
    if node_ref != "built_in:vshale":
        return None
    return {
        "node_id": "built_in:vshale",
        "node_type": "built_in:vshale",
        "name": "Built-in VShale from GR",
        "permission": "auto_run",
        "input_measurements": ["gamma_ray"],
        "input_curve_names": ["GR"],
        "outputs": [{
            "id": "VSH_GR",
            "label": "VSH_GR",
            "type": "Curve",
            "measurement": "volume_of_shale",
            "unit": "v/v",
        }],
        "params": [
            {"id": "gr_min", "label": "GR min", "type": "number", "scope": "input:gr"},
            {"id": "gr_max", "label": "GR max", "type": "number", "scope": "input:gr"},
        ],
    }
