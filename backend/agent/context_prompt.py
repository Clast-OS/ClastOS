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
    hierarchy = snapshot.active_hierarchy
    lines = [
        "Live UI context:",
        f"  View: {snapshot.project_context.active_view or 'unknown'}",
        f"  Active well: {hierarchy.well_name or hierarchy.well_id or 'none'}",
        f"  Active dataset: {hierarchy.dataset_id or 'none'}",
        f"  Active canvas: {hierarchy.canvas_id or 'none'}",
        f"  Selected curve: {hierarchy.selected_curve_name or hierarchy.selected_curve_id or 'none'}",
        f"  Selected workflow node: {hierarchy.selected_workflow_node_id or 'none'}",
        f"  Properties target: {selection.properties_type or 'none'} / {selection.properties_target_id or 'none'}",
        f"  Visible curves: {curves}",
        f"  Depth range: {depth.top} to {depth.base} {depth.unit or ''}".strip(),
        f"  Dirty session: {snapshot.app_lifecycle.pending_edits_exist}",
    ]
    return "\n".join(lines)
