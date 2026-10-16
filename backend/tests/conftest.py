"""Shared fixtures for test suite."""
import os

# Must precede every numerical import: XGBoost/CatBoost/torch each bundle
# their own OpenMP runtime, and mixing them in one process deadlocks (see
# backend/main.py). OpenMP reads this lazily at the first parallel region,
# so setting it here covers every test worker before any fit runs.
os.environ.setdefault("OMP_NUM_THREADS", "1")

import pytest

from agent.approval_store import approval_store
from agent.runtime_store import thread_store
from services.agent_context import agent_context_service

os.environ.setdefault("CLASTOS_DISABLE_BACKGROUND_TASKS", "1")

from tests.fixtures.core import api_client
from tests.fixtures.canvas import canvas_client, canvas_db_transaction, seeded_canvas_project
from tests.fixtures.crossplot import crossplot_client, seeded_crossplot_project
from tests.fixtures.curves import curves_client, seeded_curves_project
from tests.fixtures.depth_align import depth_align_client, depth_align_project, depth_align_template
from tests.fixtures.parser_display import display_defaults_conn, las_parser_db
from tests.workflow_fixtures import workflow_client, workflow_template_project
from tests.fixtures.zones import zones_client, zones_project, zones_template_project


@pytest.fixture(autouse=True)
def clear_agent_runtime():
    approval_store.clear(); thread_store.clear(); agent_context_service.reset()
    yield
    approval_store.clear(); thread_store.clear(); agent_context_service.reset()

__all__ = [
    "api_client", "canvas_client", "canvas_db_transaction", "crossplot_client",
    "curves_client", "depth_align_client", "depth_align_project", "depth_align_template",
    "display_defaults_conn", "las_parser_db",
    "seeded_canvas_project", "seeded_crossplot_project", "seeded_curves_project",
    "workflow_client", "workflow_template_project",
    "zones_client", "zones_project", "zones_template_project", "clear_agent_runtime",
]
