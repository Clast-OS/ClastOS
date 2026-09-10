import pytest

from agent.context_models import UIStateSnapshot
from agent.deps import AgentDeps
from agent.runtime import run_turn
from database.connection_project import get_active_project
from services.agent_context import agent_context_service
from tests.agent_tool_runtime import invoke_tool, tool_kind


@pytest.fixture(autouse=True)
def clear_agent_context():
    agent_context_service.reset()
    yield
    agent_context_service.reset()


def test_histogram_tools_register_as_operator():
    assert tool_kind("open_histogram") == "operator"
    assert tool_kind("set_histogram_datasets") == "operator"


def test_open_histogram_returns_ui_action(crossplot_client, seeded_crossplot_project):
    result = invoke_tool("open_histogram", {
        "well_ids": [seeded_crossplot_project["well_id"]],
        "curve_term": "GR",
        "chart_name": "GR Histogram",
        "bin_count": 40,
        "normalize": "percent",
        "group_mode": "combined",
    })

    assert result["action"] == "open_histogram"
    assert result["params"]["chart_name"] == "GR Histogram"
    assert result["params"]["curve"]["curve_name"] == "GR"
    assert result["params"]["bin_count"] == 40
    assert result["params"]["normalize"] == "percent"
    assert result["params"]["group_mode"] == "combined"
    assert result["well_ids"] == [seeded_crossplot_project["well_id"]]
    assert result["params"]["datasets"][0]["well_name"] == "15/9-19"


def test_open_histogram_accepts_well_name(crossplot_client, seeded_crossplot_project):
    result = invoke_tool("open_histogram", {
        "well_ids": ["15/9-19"],
        "curve_term": "DEN",
    })

    assert result["well_ids"] == [seeded_crossplot_project["well_id"]]
    assert result["params"]["curve"]["curve_name"] == "DEN"
    assert result["params"]["chart_name"] == "DEN histogram"


@pytest.mark.asyncio
async def test_runtime_opens_histogram_from_natural_language(crossplot_client, seeded_crossplot_project):
    active = get_active_project()
    events = []

    async def push(kind, payload):
        events.append((kind, payload))

    deps = AgentDeps(active["project_id"], {}, "thread-histogram-open", active["project_path"])
    await run_turn(
        {"provider_kind": "openrouter", "model": "demo", "api_key": "secret"},
        "create a rhob histogram fro well 15/9-19",
        deps,
        push,
    )

    ui_action = next(payload for kind, payload in events if kind == "ui_action")
    assistant = next(payload for kind, payload in events if kind == "assistant")
    assert ui_action["action"] == "open_histogram"
    assert ui_action["well_ids"] == [seeded_crossplot_project["well_id"]]
    assert ui_action["params"]["curve"]["curve_name"] == "DEN"
    assert ui_action["params"]["datasets"][0]["well_name"] == "15/9-19"
    assert "Prepared DEN histogram for 1 well" in assistant["content"]


def test_set_histogram_datasets_appends_named_well_to_active_document(crossplot_client, seeded_crossplot_project):
    active = get_active_project()
    agent_context_service.put(UIStateSnapshot.model_validate({
        "snapshot_id": "snap-histogram-append",
        "created_at": "2026-05-30T00:00:00Z",
        "source": "send_atomic",
        "project_context": {"project_id": active["project_id"], "active_view": "analysis"},
        "histogram_context": {
            "document_id": "hist-1",
            "chart_name": "GR Histogram",
            "curve": {"curve_id": seeded_crossplot_project["curve_ids"]["GR"], "curve_name": "GR"},
            "selected_well_ids": [seeded_crossplot_project["well_id"]],
            "selected_dataset_ids": [],
            "datasets": [{"selection_id": f"well:{seeded_crossplot_project['well_id']}", "well_id": seeded_crossplot_project["well_id"], "well_name": "15/9-19", "dataset_id": None, "dataset_name": "All datasets"}],
            "filters": [],
            "zone_names": [],
        },
    }))

    result = invoke_tool("set_histogram_datasets", {"well_ids": ["31/2-7"], "mode": "append"})

    assert result["action"] == "update_histogram"
    assert result["params"]["document_id"] == "hist-1"
    assert result["params"]["dataset_mode"] == "append"
    assert result["well_ids"] == [seeded_crossplot_project["well2_id"]]
    assert result["params"]["datasets"][0]["well_name"] == "31/2-7"


@pytest.mark.asyncio
async def test_runtime_appends_same_information_to_active_histogram(crossplot_client, seeded_crossplot_project):
    active = get_active_project()
    agent_context_service.put(UIStateSnapshot.model_validate({
        "snapshot_id": "snap-histogram-runtime-follow-up",
        "created_at": "2026-05-30T00:00:00Z",
        "source": "send_atomic",
        "project_context": {"project_id": active["project_id"], "active_view": "analysis"},
        "histogram_context": {
            "document_id": "hist-1",
            "chart_name": "GR Histogram",
            "curve": {"curve_id": seeded_crossplot_project["curve_ids"]["GR"], "curve_name": "GR"},
            "selected_well_ids": [seeded_crossplot_project["well_id"]],
            "selected_dataset_ids": [],
            "datasets": [{"selection_id": f"well:{seeded_crossplot_project['well_id']}", "well_id": seeded_crossplot_project["well_id"], "well_name": "15/9-19", "dataset_id": None, "dataset_name": "All datasets"}],
            "filters": [],
            "zone_names": [],
        },
    }))
    events = []

    async def push(kind, payload):
        events.append((kind, payload))

    deps = AgentDeps(active["project_id"], {}, "thread-histogram-follow-up", active["project_path"])
    await run_turn(
        {"provider_kind": "openrouter", "model": "demo", "api_key": "secret"},
        "add same information for well 31/2-7",
        deps,
        push,
    )

    ui_action = next(payload for kind, payload in events if kind == "ui_action")
    assistant = next(payload for kind, payload in events if kind == "assistant")
    assert ui_action["action"] == "update_histogram"
    assert ui_action["params"]["document_id"] == "hist-1"
    assert ui_action["params"]["dataset_mode"] == "append"
    assert ui_action["well_ids"] == [seeded_crossplot_project["well2_id"]]
    assert "Added the active histogram scope for 1 well" in assistant["content"]
