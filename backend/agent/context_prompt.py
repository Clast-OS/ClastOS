from __future__ import annotations

from agent.context_models import UIStateSnapshot


def build_ui_context(snapshot: UIStateSnapshot) -> str | None:
    curve_names = []
    for scale in snapshot.viewport_state.track_scales.values():
        label = scale.curve_name or scale.curve_id
        if label not in curve_names:
            curve_names.append(label)
    curves = ", ".join(curve_names[:6]) or "none"
    depth = snapshot.viewport_state.depth_range
    selection = snapshot.selection_context
    selected_depth = selection.selected_depth_range
    hierarchy = snapshot.active_hierarchy
    crossplot = snapshot.crossplot_context
    histogram = snapshot.histogram_context
    lines = [
        "Live UI context:",
        f"  View: {snapshot.project_context.active_view or 'unknown'}",
        f"  Data directory: {snapshot.project_context.data_directory or 'not set'}",
        f"  Active well: {hierarchy.well_name or hierarchy.well_id or 'none'}",
        f"  Active dataset: {hierarchy.dataset_id or 'none'}",
        f"  Active canvas: {hierarchy.canvas_id or 'none'}",
        f"  Selected curve: {hierarchy.selected_curve_name or hierarchy.selected_curve_id or 'none'}",
        f"  Selected workflow node: {hierarchy.selected_workflow_node_id or 'none'}",
        f"  Properties target: {selection.properties_type or 'none'} / {selection.properties_target_id or 'none'}",
        f"  Visible curves: {curves}",
        f"  Selected interval: {selected_depth.top} to {selected_depth.base} {selected_depth.unit or ''}".strip()
        if selected_depth.top is not None and selected_depth.base is not None
        else "  Selected interval: none",
        f"  Depth range: {depth.top} to {depth.base} {depth.unit or ''}".strip(),
        f"  Dirty session: {snapshot.app_lifecycle.pending_edits_exist}",
    ]
    if crossplot and crossplot.chart_id:
        crossplot_wells: list[str] = []
        for dataset in crossplot.datasets:
            label = dataset.well_name or dataset.well_id
            if label and label not in crossplot_wells:
                crossplot_wells.append(label)
        if not crossplot_wells:
            crossplot_wells = [well_id for well_id in crossplot.selected_well_ids if well_id]
        datasets = [
            f"{dataset.well_name or dataset.well_id} / {dataset.dataset_name or 'All datasets'}"
            for dataset in crossplot.datasets[:4]
        ]
        lines.extend([
            "  Active crossplot:",
            f"    Chart: {crossplot.chart_name or crossplot.chart_id}",
            f"    Axes: X={crossplot.x_curve.curve_name if crossplot.x_curve else 'none'} | Y={crossplot.y_curve.curve_name if crossplot.y_curve else 'none'}",
            f"    Color: {crossplot.color_curve.curve_name if crossplot.color_curve else crossplot.color_by or 'none'}",
            f"    Wells: {', '.join(crossplot_wells[:4]) or 'none'}",
            f"    Datasets: {'; '.join(datasets) or 'none'}",
            f"    Filters: {len(crossplot.filters)} | Trendlines: {len(crossplot.trendlines)} | Tool: {crossplot.selection_tool or 'none'}",
        ])
        endpoints = _crossplot_endpoint_labels(crossplot.endpoint_lines)
        if endpoints:
            lines.append(f"    Endpoint overlays: {'; '.join(endpoints[:4])}")
    if histogram and histogram.document_id:
        histogram_wells: list[str] = []
        for dataset in histogram.datasets:
            label = dataset.well_name or dataset.well_id
            if label and label not in histogram_wells:
                histogram_wells.append(label)
        if not histogram_wells:
            histogram_wells = [well_id for well_id in histogram.selected_well_ids if well_id]
        datasets = [
            f"{dataset.well_name or dataset.well_id} / {dataset.dataset_name or 'All datasets'}"
            for dataset in histogram.datasets[:4]
        ]
        lines.extend([
            "  Active histogram:",
            f"    Document: {histogram.chart_name or histogram.document_id}",
            f"    Curve: {histogram.curve.curve_name if histogram.curve else 'none'}",
            f"    Wells: {', '.join(histogram_wells[:4]) or 'none'}",
            f"    Datasets: {'; '.join(datasets) or 'none'}",
            f"    Filters: {len(histogram.filters)}",
        ])
    return "\n".join(lines)


def _crossplot_endpoint_labels(endpoint_lines: list[dict]) -> list[str]:
    labels: list[str] = []
    for line in endpoint_lines:
        points = line.get("points") if isinstance(line, dict) else None
        if not isinstance(points, list):
            continue
        point_labels = []
        for point in points[:4]:
            if not isinstance(point, dict):
                continue
            point_labels.append(
                f"{point.get('x_param_id')}={point.get('x')}, {point.get('y_param_id')}={point.get('y')}"
            )
        if point_labels:
            labels.append(f"{line.get('label') or line.get('line_id')}: {', '.join(point_labels)}")
    return labels
