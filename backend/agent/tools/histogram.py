from pydantic_ai import RunContext
from pydantic_ai.exceptions import ModelRetry

from agent.deps import AgentDeps
from database.connection import get_db
from services.agent_context import agent_context_service

from ._common import tool
from .crossplot_support import dataset_selections, payload, resolve_axis, scope_from_input
from .histogram_schemas import HistogramDatasetInput, HistogramOpenInput


def histogram_ctx(ctx: RunContext[AgentDeps]):
    current = agent_context_service.get_for_project(ctx.deps.project_id)
    return current.histogram_context if current else None


def document_id_or_retry(ctx: RunContext[AgentDeps], document_id: str | None) -> str:
    active = histogram_ctx(ctx)
    resolved = document_id or (active.document_id if active else None)
    if not resolved:
        raise ModelRetry("No active histogram is open. Open or select a histogram first.")
    return resolved


async def open_histogram(ctx: RunContext[AgentDeps], params: HistogramOpenInput) -> dict:
    """Open a histogram in the Analysis Workspace for one curve across selected wells or datasets."""
    well_ids, dataset_ids = scope_from_input(
        ctx,
        params.well_ids,
        params.dataset_ids,
        plot_kind="histogram",
    )
    with get_db.locked_connection() as _:
        curve = resolve_axis(params.curve_term, well_ids, dataset_ids, plot_kind="histogram")
    chart_name = params.chart_name or f"{curve['curve_name']} histogram"
    return {
        **payload(
            "open_histogram",
            chart_name=chart_name,
            datasets=dataset_selections(well_ids, dataset_ids),
            curve=curve,
            interval_mode="zones" if params.zone_dataset_name else "full",
            zone_dataset_name=params.zone_dataset_name,
            zone_names=params.zone_names,
            bin_count=params.bin_count,
            normalize=params.normalize,
            group_mode=params.group_mode,
            render_mode=params.render_mode,
            x_log=params.x_log,
            x_min=params.x_min,
            x_max=params.x_max,
        ),
        "chart_name": chart_name,
        "well_ids": well_ids,
        "dataset_ids": dataset_ids,
    }


async def set_histogram_datasets(ctx: RunContext[AgentDeps], params: HistogramDatasetInput) -> dict:
    """Replace or append wells/datasets on the active histogram while keeping its current curve and display settings."""
    document_id = document_id_or_retry(ctx, params.document_id)
    well_ids, dataset_ids = scope_from_input(
        ctx,
        params.well_ids,
        params.dataset_ids,
        plot_kind="histogram",
    )
    return {
        **payload(
            "update_histogram",
            document_id=document_id,
            datasets=dataset_selections(well_ids, dataset_ids),
            dataset_mode=params.mode,
        ),
        "document_id": document_id,
        "dataset_mode": params.mode,
        "well_ids": well_ids,
        "dataset_ids": dataset_ids,
    }


def get_histogram_tools() -> list:
    return [
        tool(open_histogram, kind="operator"),
        tool(set_histogram_datasets, kind="operator"),
    ]
