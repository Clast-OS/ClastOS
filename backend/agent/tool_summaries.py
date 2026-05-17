from __future__ import annotations

from typing import Any


def summarize_tool_result(name: str, value: Any) -> str | None:
    if not isinstance(value, dict):
        return None
    if name == "list_wells":
        return wells_summary(value.get("wells") or [])
    if name == "list_datasets":
        return datasets_summary(value)
    if name == "list_user_node_capabilities":
        return nodes_summary(value.get("capabilities") or [])
    return None


def wells_summary(wells: list[dict]) -> str:
    names = _names([str(w.get("well_name") or "") for w in wells])
    noun = "well" if len(wells) == 1 else "wells"
    return (
        f"Current project has {len(wells)} active {noun}: {names}. "
        "You can run an SOP or node computation, display curves on the canvas, "
        "or build crossplots and histograms from here."
    )


def datasets_summary(value: dict) -> str:
    if "datasets" in value:
        datasets = value.get("datasets") or []
        names = _names([str(d.get("name") or "") for d in datasets])
        noun = "dataset" if len(datasets) == 1 else "datasets"
        return f"I found {len(datasets)} {noun}: {names}."
    wells = value.get("wells") or []
    count = sum(len(w.get("datasets", [])) for w in wells)
    noun = "dataset" if count == 1 else "datasets"
    return f"Current project has {count} active {noun} across {len(wells)} wells."


def nodes_summary(nodes: list[dict]) -> str:
    names = _names([str(n.get("name") or n.get("node_id") or "") for n in nodes])
    noun = "node command" if len(nodes) == 1 else "node commands"
    return f"I found {len(nodes)} callable {noun}: {names}."


def _names(values: list[str], limit: int = 8) -> str:
    clean = [value for value in values if value]
    if not clean:
        return "none"
    shown = ", ".join(clean[:limit])
    return shown if len(clean) <= limit else f"{shown}, and {len(clean) - limit} more"
