from __future__ import annotations

from typing import Any


def summarize_tool_result(name: str, value: Any) -> str | None:
    if not isinstance(value, dict):
        return None
    if name == "list_wells":
        return wells_summary(value.get("wells") or [])
    if name == "list_datasets":
        return datasets_summary(value)
    if name == "add_curve_to_canvas":
        return canvas_curve_summary(value)
    if name == "open_crossplot":
        if value.get("action") == "update_crossplot":
            return crossplot_dataset_summary(value)
        return crossplot_summary(value)
    if name == "open_histogram":
        return histogram_summary(value)
    if name == "set_histogram_datasets":
        return histogram_dataset_summary(value)
    if name == "set_crossplot_datasets":
        return crossplot_dataset_summary(value)
    if name == "set_crossplot_endpoint":
        return crossplot_endpoint_summary(value)
    if name == "create_zone_dataset":
        return zone_dataset_summary(value)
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
    if not nodes:
        return "No user nodes are configured in this project."
    lines = [f"I found {len(nodes)} callable node command{'s' if len(nodes) > 1 else ''}:"]
    for n in nodes[:5]:
        name = n.get("name") or n.get("node_id") or "?"
        ins = sorted(set(m for m in (n.get("input_measurements") or []) + (n.get("input_curve_names") or [])))
        ps = [(p.get("id", ""), p.get("label", ""), p.get("type", "")) for p in (n.get("params") or [])]
        lines.append(f"  {name} — inputs=[{', '.join(ins) if ins else 'none'}], params=[{', '.join(f'{p[1]} ({p[0]}:{p[2]})' for p in ps) if ps else 'none'}]")
    return "\n".join(lines)


def canvas_curve_summary(value: dict) -> str:
    curve = value.get("curve") or {}
    curve_name = curve.get("curve_name") or "Curve"
    canvas_name = value.get("name") or "the active canvas"
    status = value.get("status")
    if status == "already_present":
        return f"{curve_name} is already on {canvas_name}."
    return f"Added {curve_name} to {canvas_name}."


def crossplot_summary(value: dict) -> str:
    chart_name = value.get("chart_name") or "the crossplot"
    well_count = len(value.get("well_ids") or [])
    return f"Prepared {chart_name} for {well_count} well{'s' if well_count != 1 else ''}. This crossplot stays active for follow-up edits."


def histogram_summary(value: dict) -> str:
    chart_name = value.get("chart_name") or "the histogram"
    well_count = len(value.get("well_ids") or [])
    return f"Prepared {chart_name} for {well_count} well{'s' if well_count != 1 else ''}."


def histogram_dataset_summary(value: dict) -> str:
    well_count = len(value.get("well_ids") or [])
    mode = "append" if value.get("dataset_mode") == "append" else "replace"
    verb = "Added" if mode == "append" else "Updated"
    return f"{verb} the active histogram scope for {well_count} well{'s' if well_count != 1 else ''}."


def crossplot_dataset_summary(value: dict) -> str:
    well_count = len(value.get("well_ids") or [])
    mode = "append" if value.get("dataset_mode") == "append" else "replace"
    verb = "Added" if mode == "append" else "Updated"
    return f"{verb} the active crossplot scope for {well_count} well{'s' if well_count != 1 else ''}."


def crossplot_endpoint_summary(value: dict) -> str:
    input_term = value.get("input_term") or "curve"
    endpoint_term = value.get("endpoint_term") or "endpoint"
    scope = "all wells" if value.get("scope") == "all" else "the active row"
    return f"Updated the {input_term} {endpoint_term} endpoint to {value.get('value')} for {scope} in the active crossplot."


def zone_dataset_summary(value: dict) -> str:
    slot = next((item for item in (value.get("slots") or []) if item.get("zone_name")), {})
    name = value.get("name") or "the zonation dataset"
    top = slot.get("top_md", value.get("envelope_top_md"))
    base = slot.get("base_md", value.get("envelope_base_md"))
    return f"Created {name} with {slot.get('zone_name') or 'Zone 1'} covering {top} to {base}."


def _names(values: list[str], limit: int = 8) -> str:
    clean = [value for value in values if value]
    if not clean:
        return "none"
    shown = ", ".join(clean[:limit])
    return shown if len(clean) <= limit else f"{shown}, and {len(clean) - limit} more"
