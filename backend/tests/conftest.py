"""Shared fixtures for test suite."""
import os

import pytest

from agent.approval_store import approval_store
from agent.runtime_store import thread_store

os.environ.setdefault("CLASTOS_DISABLE_BACKGROUND_TASKS", "1")

from tests.fixtures.canvas import canvas_client, canvas_db_transaction, seeded_canvas_project
from tests.fixtures.crossplot import crossplot_client, seeded_crossplot_project
from tests.fixtures.curves import curves_client, seeded_curves_project
from tests.fixtures.parser_display import display_defaults_conn, las_parser_db
from tests.fixtures.zones import zones_client, zones_project, zones_template_project


@pytest.fixture(autouse=True)
def clear_agent_runtime():
    approval_store.clear(); thread_store.clear()
    yield
    approval_store.clear(); thread_store.clear()

__all__ = [
    "canvas_client", "canvas_db_transaction", "crossplot_client",
    "curves_client", "display_defaults_conn", "las_parser_db",
    "seeded_canvas_project", "seeded_crossplot_project", "seeded_curves_project",
    "zones_client", "zones_project", "zones_template_project", "clear_agent_runtime",
]
