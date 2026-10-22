"""Router registry — the single place that wires API modules into the app.

Add new routers to ROUTERS instead of editing main.py. Order is preserved
as listed. Routers that were recently given a canonical prefix also export
a hidden ``legacy_router`` serving the pre-prefix URL space; those are
listed directly after their canonical router and can be dropped once all
clients migrate.
"""
from api import (
    agent, agent_commands, agent_context, auth, canvases, capillary_pressure, crossplot, curves, depth_align, depth_shift,
    events, formation_tops_compat, import_commit as import_commit_api,
    histogram,
    intent_routes, inventory as inventory_api, loading, ontology as ontology_api,
    project_items, project_trash,
    projects, proposals, scope as scope_api, sonic_lab, user_nodes, vault,
    workflow_runner, workflow_scope_oracle, zones_datasets, zones_edit,
)

ROUTERS = [
    auth.router,
    agent.router,
    agent_commands.router,
    agent_context.router,
    projects.router,
    project_items.router,
    project_trash.router,
    proposals.router,
    vault.router,
    loading.router,
    capillary_pressure.router,
    sonic_lab.router,
    curves.router,
    canvases.router,
    canvases.legacy_router,
    crossplot.router,
    crossplot.legacy_router,
    histogram.router,
    histogram.legacy_router,
    formation_tops_compat.router,
    scope_api.router,
    user_nodes.router,
    workflow_scope_oracle.router,
    workflow_runner.router,
    inventory_api.router,
    intent_routes.router,
    ontology_api.router,
    import_commit_api.router,
    zones_datasets.router,
    zones_edit.router,
    depth_align.router,
    depth_shift.router,
    events.router,
]
