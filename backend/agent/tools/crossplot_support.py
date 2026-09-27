from __future__ import annotations

from typing import Any

from pydantic_ai import RunContext
from pydantic_ai.exceptions import ModelRetry

from agent.deps import AgentDeps
from ontology import resolve_project_id
from ontology.views import inventory_wells
from services.agent_context import agent_context_service
from services.crossplot_lookup import resolve_curve

from ._common import conn
from .crossplot_schemas import CrossplotFilterInput

ML_TRENDLINES = {"random_forest", "gaussian_process", "gradient_boosting"}
TRENDLINE_STYLE = {
    "linear": {"color": "var(--color-warning)", "label": "Linear"},
    "logarithmic": {"color": "var(--color-warning)", "label": "Logarithmic"},
    "polynomial2": {"color": "var(--color-accentColor)", "label": "Polynomial (d=2)"},
    "power_law": {"color": "#34D399", "label": "Power Law"},
    "exponential": {"color": "#F87171", "label": "Exponential"},
    "random_forest": {"color": "#FB923C", "label": "Random Forest"},
    "gaussian_process": {"color": "#E879F9", "label": "Gaussian Process"},
    "gradient_boosting": {"color": "#4ADE80", "label": "Gradient Boosting"},
}

def payload(action: str, **params) -> dict[str, Any]:
    return {"status": "success", "ui_action": True, "action": action, "params": params}

def snapshot(ctx: RunContext[AgentDeps]):
    return agent_context_service.get_for_project(ctx.deps.project_id)

def crossplot_ctx(ctx: RunContext[AgentDeps]):
    current = snapshot(ctx)
    return current.crossplot_context if current else None


def well_index() -> tuple[dict[str, dict[str, Any]], dict[str, tuple[dict[str, Any], dict[str, Any]]]]:
    connection = conn()
    wells = inventory_wells(connection, resolve_project_id(connection))
    by_well = {str(well["well_id"]): well for well in wells}
    by_dataset: dict[str, tuple[dict[str, Any], dict[str, Any]]] = {}
    for well in wells:
        for dataset in well.get("datasets", []):
            by_dataset[str(dataset["id"])] = (well, dataset)
    return by_well, by_dataset


def scope_from_input(
    ctx: RunContext[AgentDeps],
    well_ids: list[str] | None = None,
    dataset_ids: list[str] | None = None,
    *,
    plot_kind: str = "crossplot",
) -> tuple[list[str], list[str]]:
    active_crossplot = crossplot_ctx(ctx)
    current = snapshot(ctx)
    requested_wells = [item for item in (well_ids or []) if item]
    requested_datasets = [item for item in (dataset_ids or []) if item]
    by_well, by_dataset = well_index()
    resolved_wells = (
        _resolve_well_refs(requested_wells, by_well)
        if requested_wells
        else list(active_crossplot.selected_well_ids if active_crossplot else [])
    )
    resolved_datasets = requested_datasets or list(active_crossplot.selected_dataset_ids if active_crossplot else [])
    if resolved_datasets:
        resolved_wells.extend(
            str(by_dataset[dataset_id][0]["well_id"])
            for dataset_id in resolved_datasets
            if dataset_id in by_dataset
        )
    if not resolved_wells and current and current.active_hierarchy.well_id:
        resolved_wells = [current.active_hierarchy.well_id]
    unique_wells = [well_id for well_id in dict.fromkeys(resolved_wells) if well_id in by_well]
    unique_datasets = [dataset_id for dataset_id in dict.fromkeys(resolved_datasets) if dataset_id in by_dataset]
    if not unique_wells:
        raise ModelRetry(f"Choose at least one well for the {plot_kind} or make a well active first.")
    return unique_wells, unique_datasets


def dataset_selections(well_ids: list[str], dataset_ids: list[str]) -> list[dict[str, Any]]:
    by_well, by_dataset = well_index()
    selections: list[dict[str, Any]] = []
    dataset_scope = set(dataset_ids)
    for well_id in well_ids:
        well = by_well.get(well_id)
        if not well:
            continue
        selected = [
            dataset for dataset in well.get("datasets", [])
            if dataset_scope and str(dataset["id"]) in dataset_scope
        ]
        if selected:
            for dataset in selected:
                selections.append(_dataset_selection(well_id, well["well_name"], str(dataset["id"]), dataset["name"]))
            continue
        selections.append(_dataset_selection(well_id, well["well_name"], None, "All datasets"))
    for dataset_id in dataset_ids:
        if any(item["dataset_id"] == dataset_id for item in selections):
            continue
        match = by_dataset.get(dataset_id)
        if not match:
            continue
        well, dataset = match
        selections.append(_dataset_selection(str(well["well_id"]), well["well_name"], dataset_id, dataset["name"]))
    return selections


def resolve_axis(term: str, well_ids: list[str], dataset_ids: list[str], *, plot_kind: str = "crossplot") -> dict[str, Any]:
    matches = resolve_curve(conn(), term, well_ids, dataset_ids).get("matches") or []
    if not matches:
        raise ModelRetry(f"I could not find a {plot_kind} curve matching '{term}'.")
    exact = [
        match for match in matches
        if str(match.get("curve_id") or "") == term
        or str(match.get("curve_name") or "").strip().lower() == term.strip().lower()
        or str(match.get("display_name") or "").strip().lower() == term.strip().lower()
    ]
    narrowed = _dedupe_curve_matches(exact or matches)
    if len(narrowed) > 1:
        options = ", ".join(str(match.get("curve_name") or "?") for match in narrowed[:5])
        raise ModelRetry(f"I found multiple curve matches for '{term}': {options}. Narrow the dataset or use the exact mnemonic.")
    match = narrowed[0]
    return {
        "curve_id": str(match.get("curve_id") or ""),
        "curve_name": str(match.get("curve_name") or term),
        "quantity_type": match.get("quantity_type"),
    }


def filter_label(params: CrossplotFilterInput, expression_curve_name: str | None) -> str:
    if params.label:
        return params.label
    if params.type == "depth_range":
        return f"Depth {params.depth_from} - {params.depth_to}"
    if params.type == "formation":
        names = ", ".join(params.formation_names)
        return f"Formation: {names or 'Select formation'}"
    if params.type == "well":
        return f"Well filter ({len(params.well_ids)})"
    if params.type == "cluster":
        ids = ", ".join(str(item) for item in params.cluster_ids)
        return f"{expression_curve_name or 'Cluster'} {ids}".strip()
    if not params.conditions:
        return expression_curve_name or "Curve"
    return " ".join(_condition_labels(expression_curve_name or "Curve", params.conditions))


def chart_id_or_retry(ctx: RunContext[AgentDeps], chart_id: str | None) -> str:
    active = crossplot_ctx(ctx)
    resolved = chart_id or (active.chart_id if active else None)
    if not resolved:
        raise ModelRetry("No active crossplot is open. Open or select a crossplot first.")
    return resolved


def trendline_payload(kind: str, response: dict[str, Any], apply_to: str) -> dict[str, Any]:
    style = TRENDLINE_STYLE.get(kind, {"color": "var(--color-warning)", "label": kind.replace("_", " ").title()})
    return {
        "trendline_id": response.get("trendline_id"),
        "label": response.get("equation_str") or style["label"],
        "type": kind,
        "degree": response.get("degree"),
        "apply_to": apply_to,
        "visible": True,
        "color": style["color"],
        "r2": response.get("r2"),
        "rmse": response.get("rmse"),
        "cv_r2_mean": response.get("cv_r2_mean"),
        "equation_str": response.get("equation_str"),
        "curve_points": response.get("curve_points"),
        "ci_upper": response.get("ci_upper"),
        "ci_lower": response.get("ci_lower"),
        "workflow_instance_id": response.get("workflow_instance_id"),
    }


def _dataset_selection(well_id: str, well_name: str, dataset_id: str | None, dataset_name: str) -> dict[str, Any]:
    return {
        "selection_id": f"dataset:{dataset_id}" if dataset_id else f"well:{well_id}",
        "well_id": well_id,
        "well_name": well_name,
        "dataset_id": dataset_id,
        "dataset_name": dataset_name,
        "visible": True,
    }


def _resolve_well_refs(requested_wells: list[str], by_well: dict[str, dict[str, Any]]) -> list[str]:
    by_name = {
        str(well.get("well_name") or "").strip().lower(): well_id
        for well_id, well in by_well.items()
        if well.get("well_name")
    }
    resolved: list[str] = []
    unresolved: list[str] = []
    for ref in requested_wells:
        text = str(ref).strip()
        if not text:
            continue
        well_id = text if text in by_well else by_name.get(text.lower())
        if well_id:
            resolved.append(well_id)
        else:
            unresolved.append(text)
    if unresolved:
        names = ", ".join(unresolved)
        raise ModelRetry(f"I could not find an active well matching: {names}.")
    return resolved


def _dedupe_curve_matches(matches: list[dict[str, Any]]) -> list[dict[str, Any]]:
    unique: dict[tuple[str, str | None], dict[str, Any]] = {}
    for match in matches:
        key = (str(match.get("curve_name") or "").strip().lower(), match.get("quantity_type"))
        unique.setdefault(key, match)
    return list(unique.values())


def _condition_labels(curve_name: str, conditions: list[dict[str, Any]]) -> list[str]:
    labels: list[str] = []
    for condition in conditions:
        operator = str(condition.get("operator") or "")
        value = condition.get("value")
        value2 = condition.get("value2")
        labels.append(f"{value} < {curve_name} < {value2}" if operator == "between" else f"{curve_name} {operator} {value}")
    return labels
