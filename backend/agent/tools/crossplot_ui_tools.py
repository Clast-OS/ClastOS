from pydantic_ai import RunContext
from pydantic_ai.exceptions import ModelRetry

from agent.deps import AgentDeps
from database.connection import get_db
from services.crossplot_service import fit_classical_trendline, fit_ml_trendline

from ._common import conn, tool
from .crossplot_schemas import (
    CrossplotAxesInput,
    CrossplotDatasetInput,
    CrossplotDisplayInput,
    CrossplotEndpointInput,
    CrossplotFilterInput,
    CrossplotIntervalInput,
    CrossplotOpenInput,
    CrossplotTrendlineInput,
)
from .crossplot_support import (
    ML_TRENDLINES,
    chart_id_or_retry,
    crossplot_ctx,
    dataset_selections,
    filter_label,
    payload,
    resolve_axis,
    scope_from_input,
    trendline_payload,
)


async def open_crossplot(ctx: RunContext[AgentDeps], params: CrossplotOpenInput) -> dict:
    """Open a new crossplot. Use this for the first chart, not for follow-up edits to an active crossplot."""
    active = crossplot_ctx(ctx)
    if active and not params.x_term and not params.y_term:
        if not params.well_ids and not params.dataset_ids:
            raise ModelRetry("Tell me which well or dataset to add to the active crossplot.")
        chart_id = chart_id_or_retry(ctx, None)
        well_ids, dataset_ids = scope_from_input(ctx, params.well_ids, params.dataset_ids)
        return {
            **payload(
                "update_crossplot",
                chart_id=chart_id,
                datasets=dataset_selections(well_ids, dataset_ids),
                dataset_mode="append",
            ),
            "chart_id": chart_id,
            "dataset_mode": "append",
            "well_ids": well_ids,
            "dataset_ids": dataset_ids,
        }
    if not params.x_term or not params.y_term:
        raise ModelRetry("Tell me both the X and Y curves for the crossplot.")
    well_ids, dataset_ids = scope_from_input(ctx, params.well_ids, params.dataset_ids)
    with get_db.locked_connection() as _:
        x_curve = resolve_axis(params.x_term, well_ids, dataset_ids)
        y_curve = resolve_axis(params.y_term, well_ids, dataset_ids)
        color_curve = resolve_axis(params.color_term, well_ids, dataset_ids) if params.color_term else None
    chart_name = params.chart_name or f"{x_curve['curve_name']} vs {y_curve['curve_name']}"
    return {
        **payload(
            "open_crossplot",
            chart_name=chart_name,
            datasets=dataset_selections(well_ids, dataset_ids),
            x_curve=x_curve,
            y_curve=y_curve,
            color_curve=color_curve,
            color_by="curve" if color_curve else params.color_by,
            interval_mode="zones" if params.zone_dataset_name else "full",
            zone_dataset_name=params.zone_dataset_name,
            zone_names=params.zone_names,
            show_mineral_lines=params.show_mineral_lines,
            show_x_hist=params.show_x_hist,
            show_y_hist=params.show_y_hist,
        ),
        "chart_name": chart_name,
        "well_ids": well_ids,
        "dataset_ids": dataset_ids,
    }


async def set_crossplot_datasets(ctx: RunContext[AgentDeps], params: CrossplotDatasetInput) -> dict:
    """Replace or append wells/datasets on the active crossplot while keeping its current axes and display settings."""
    chart_id = chart_id_or_retry(ctx, params.chart_id)
    well_ids, dataset_ids = scope_from_input(ctx, params.well_ids, params.dataset_ids)
    return {
        **payload("update_crossplot", chart_id=chart_id, datasets=dataset_selections(well_ids, dataset_ids), dataset_mode=params.mode),
        "chart_id": chart_id,
        "dataset_mode": params.mode,
        "well_ids": well_ids,
        "dataset_ids": dataset_ids,
    }


async def set_crossplot_axes(ctx: RunContext[AgentDeps], params: CrossplotAxesInput) -> dict:
    chart_id = chart_id_or_retry(ctx, params.chart_id)
    active = crossplot_ctx(ctx)
    well_ids, dataset_ids = scope_from_input(ctx, list(active.selected_well_ids if active else []), list(active.selected_dataset_ids if active else []))
    updates = {"chart_id": chart_id}
    with get_db.locked_connection() as _:
        if params.x_term:
            updates["x_curve"] = resolve_axis(params.x_term, well_ids, dataset_ids)
        if params.y_term:
            updates["y_curve"] = resolve_axis(params.y_term, well_ids, dataset_ids)
        if params.color_term is not None:
            updates["color_curve"] = resolve_axis(params.color_term, well_ids, dataset_ids) if params.color_term else None
            updates["color_by"] = "curve" if params.color_term else (params.color_by or "well")
    if params.color_by:
        updates["color_by"] = params.color_by
    return {**payload("update_crossplot", **updates), "chart_id": chart_id}


async def set_crossplot_display(ctx: RunContext[AgentDeps], params: CrossplotDisplayInput) -> dict:
    chart_id = chart_id_or_retry(ctx, params.chart_id)
    return {
        **payload(
            "update_crossplot",
            chart_id=chart_id,
            show_mineral_lines=params.show_mineral_lines,
            show_x_hist=params.show_x_hist,
            show_y_hist=params.show_y_hist,
            point_size=params.point_size,
            point_shape=params.point_shape,
            filtered_opacity=params.filtered_opacity,
            point_border_width=params.point_border_width,
            point_border_color=params.point_border_color,
            selection_tool=params.selection_tool,
            x_log=params.x_log,
            y_log=params.y_log,
            x_reversed=params.x_reversed,
            y_reversed=params.y_reversed,
            x_min=params.x_min,
            x_max=params.x_max,
            y_min=params.y_min,
            y_max=params.y_max,
        ),
        "chart_id": chart_id,
    }


async def set_crossplot_interval(ctx: RunContext[AgentDeps], params: CrossplotIntervalInput) -> dict:
    chart_id = chart_id_or_retry(ctx, params.chart_id)
    return {**payload("update_crossplot", chart_id=chart_id, interval_mode=params.interval_mode, zone_dataset_name=params.zone_dataset_name, zone_names=params.zone_names), "chart_id": chart_id}


async def add_crossplot_filter(ctx: RunContext[AgentDeps], params: CrossplotFilterInput) -> dict:
    chart_id = chart_id_or_retry(ctx, params.chart_id)
    active = crossplot_ctx(ctx)
    well_ids, dataset_ids = scope_from_input(ctx, list(active.selected_well_ids if active else []), list(active.selected_dataset_ids if active else []))
    expression_curve = resolve_axis(params.expression_curve_term, well_ids, dataset_ids) if params.expression_curve_term else None
    cluster_curve = resolve_axis(params.cluster_curve_term, well_ids, dataset_ids) if params.cluster_curve_term else None
    filter_payload = {
        "filter_id": f"agent_filter_{len(active.filters) + 1 if active else 1}",
        "type": params.type,
        "label": filter_label(params, expression_curve["curve_name"] if expression_curve else None),
        "enabled": params.enabled,
        "logic": params.logic,
        "inverted": params.inverted,
        "color": params.color,
        "depth_from": params.depth_from,
        "depth_to": params.depth_to,
        "formation_names": params.formation_names,
        "cluster_curve_id": cluster_curve["curve_id"] if cluster_curve else None,
        "cluster_ids": params.cluster_ids,
        "expression_curve_id": expression_curve["curve_id"] if expression_curve else None,
        "expression_curve_name": expression_curve["curve_name"] if expression_curve else None,
        "conditions": params.conditions,
        "well_ids": params.well_ids,
    }
    return {**payload("add_crossplot_filter", chart_id=chart_id, filter=filter_payload), "chart_id": chart_id, "filter": filter_payload}


async def clear_crossplot_filters(ctx: RunContext[AgentDeps], params: CrossplotAxesInput) -> dict:
    chart_id = chart_id_or_retry(ctx, params.chart_id)
    return {**payload("clear_crossplot_filters", chart_id=chart_id), "chart_id": chart_id}


async def add_crossplot_trendline(ctx: RunContext[AgentDeps], params: CrossplotTrendlineInput) -> dict:
    chart_id = chart_id_or_retry(ctx, params.chart_id)
    active = crossplot_ctx(ctx)
    if not active or not active.x_curve or not active.y_curve:
        raise ModelRetry("The active crossplot needs both X and Y axes before I can add a trendline.")
    well_ids, dataset_ids = scope_from_input(ctx, active.selected_well_ids, active.selected_dataset_ids)
    zone_dataset_name = active.zone_dataset_name if active.interval_mode == "zones" else None
    depths = list(active.selected_depths) if params.apply_to == "selection" else None
    if params.apply_to == "selection" and not depths:
        raise ModelRetry("There is no active crossplot selection to fit a selection-only trendline.")
    with get_db.locked_connection() as _:
        response = fit_ml_trendline(conn(), well_ids, dataset_ids, active.x_curve.curve_name or "", active.y_curve.curve_name or "", list(active.filters), params.apply_to, depths, zone_dataset_name, list(active.zone_names), params.kind, {}, 5, False) if params.kind in ML_TRENDLINES else fit_classical_trendline(conn(), well_ids, dataset_ids, active.x_curve.curve_name or "", active.y_curve.curve_name or "", "polynomial" if params.kind == "polynomial2" else params.kind, list(active.filters), params.apply_to, depths, zone_dataset_name, list(active.zone_names), params.degree if params.degree is not None else (2 if params.kind == "polynomial2" else 1), params.confidence_interval or 0.0, params.equation)
    trendline = trendline_payload(params.kind, response, params.apply_to)
    return {**payload("add_crossplot_trendline", chart_id=chart_id, trendline=trendline), "chart_id": chart_id, "trendline": trendline}


async def set_crossplot_endpoint(ctx: RunContext[AgentDeps], params: CrossplotEndpointInput) -> dict:
    """Set a user-node endpoint point on the active crossplot, such as NPHI shale = 0.45 across all wells."""
    chart_id = chart_id_or_retry(ctx, params.chart_id)
    return {
        **payload(
            "update_crossplot_endpoint",
            chart_id=chart_id,
            input_term=params.input_term,
            endpoint_term=params.endpoint_term,
            value=params.value,
            scope=params.scope,
            commit=params.commit,
        ),
        "chart_id": chart_id,
        "input_term": params.input_term,
        "endpoint_term": params.endpoint_term,
        "value": params.value,
        "scope": params.scope,
        "commit": params.commit,
    }


def get_crossplot_ui_tools() -> list:
    return [
        tool(open_crossplot, kind="operator"),
        tool(set_crossplot_datasets, kind="operator"),
        tool(set_crossplot_axes, kind="operator"),
        tool(set_crossplot_display, kind="operator"),
        tool(set_crossplot_interval, kind="operator"),
        tool(add_crossplot_filter, kind="operator"),
        tool(clear_crossplot_filters, kind="operator"),
        tool(add_crossplot_trendline, kind="operator"),
        # Commits endpoint overlays to the chart: must stay approval-gated.
        tool(set_crossplot_endpoint, kind="operator", requires_approval=True),
    ]
