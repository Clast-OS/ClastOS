from __future__ import annotations


def normalize_vshale_config(config: dict) -> dict:
    current = dict(config)
    if "gr_min" in current and "gr_min_source" not in current:
        current["gr_min_source"] = "manual"
        current["gr_min_manual"] = current["gr_min"]
    if "gr_max" in current and "gr_max_source" not in current:
        current["gr_max_source"] = "manual"
        current["gr_max_manual"] = current["gr_max"]
    return current
