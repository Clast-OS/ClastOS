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


def test_crossplot_tools_register_as_operator():
    assert tool_kind("open_crossplot") == "operator"
    assert tool_kind("set_crossplot_axes") == "operator"
    assert tool_kind("add_crossplot_trendline") == "operator"
    assert tool_kind("set_crossplot_endpoint") == "operator"


def test_open_crossplot_returns_ui_action(crossplot_client, seeded_crossplot_project):
    result = invoke_tool("open_crossplot", {
        "well_ids": [seeded_crossplot_project["well_id"]],
        "x_term": "NEU",
        "y_term": "DEN",
        "color_term": "GR",
        "chart_name": "Density Neutron",
    })
    assert result["action"] == "open_crossplot"
    assert result["params"]["chart_name"] == "Density Neutron"
    assert result["params"]["x_curve"]["curve_name"] == "NEU"
    assert result["params"]["y_curve"]["curve_name"] == "DEN"
    assert result["params"]["color_curve"]["curve_name"] == "GR"


def test_open_crossplot_accepts_well_name(crossplot_client, seeded_crossplot_project):
    result = invoke_tool("open_crossplot", {
        "well_ids": ["15/9-19"],
        "x_term": "DEN",
        "y_term": "NEU",
    })

    assert result["well_ids"] == [seeded_crossplot_project["well_id"]]
    assert result["params"]["datasets"][0]["well_name"] == "15/9-19"
    assert result["params"]["x_curve"]["curve_name"] == "DEN"
    assert result["params"]["y_curve"]["curve_name"] == "NEU"


def test_set_crossplot_datasets_appends_named_well_to_active_chart(crossplot_client, seeded_crossplot_project):
    active = get_active_project()
    agent_context_service.put(UIStateSnapshot.model_validate({
        "snapshot_id": "snap-crossplot-append",
        "created_at": "2026-05-30T00:00:00Z",
        "source": "send_atomic",
        "project_context": {"project_id": active["project_id"], "active_view": "analysis"},
        "crossplot_context": {
            "chart_id": "chart-1",
            "chart_name": "Density Neutron",
            "x_curve": {"curve_id": seeded_crossplot_project["curve_ids"]["DEN"], "curve_name": "DEN"},
            "y_curve": {"curve_id": seeded_crossplot_project["curve_ids"]["NEU"], "curve_name": "NEU"},
            "selected_well_ids": [seeded_crossplot_project["well_id"]],
            "selected_dataset_ids": [],
            "datasets": [{"selection_id": f"well:{seeded_crossplot_project['well_id']}", "well_id": seeded_crossplot_project["well_id"], "well_name": "15/9-19", "dataset_id": None, "dataset_name": "All datasets"}],
            "filters": [],
            "trendlines": [],
            "zone_names": [],
            "selected_depths": [],
        },
    }))

    result = invoke_tool("set_crossplot_datasets", {"well_ids": ["31/2-7"], "mode": "append"})

    assert result["action"] == "update_crossplot"
    assert result["params"]["chart_id"] == "chart-1"
    assert result["params"]["dataset_mode"] == "append"
    assert result["well_ids"] == [seeded_crossplot_project["well2_id"]]
    assert result["params"]["datasets"][0]["well_name"] == "31/2-7"


def test_open_crossplot_without_axes_appends_named_well_to_active_chart(crossplot_client, seeded_crossplot_project):
    active = get_active_project()
    agent_context_service.put(UIStateSnapshot.model_validate({
        "snapshot_id": "snap-crossplot-open-follow-up",
        "created_at": "2026-05-30T00:00:00Z",
        "source": "send_atomic",
        "project_context": {"project_id": active["project_id"], "active_view": "analysis"},
        "crossplot_context": {
            "chart_id": "chart-1",
            "chart_name": "Density Neutron",
            "x_curve": {"curve_id": seeded_crossplot_project["curve_ids"]["DEN"], "curve_name": "DEN"},
            "y_curve": {"curve_id": seeded_crossplot_project["curve_ids"]["NEU"], "curve_name": "NEU"},
            "selected_well_ids": [seeded_crossplot_project["well_id"]],
            "selected_dataset_ids": [],
            "datasets": [{"selection_id": f"well:{seeded_crossplot_project['well_id']}", "well_id": seeded_crossplot_project["well_id"], "well_name": "15/9-19", "dataset_id": None, "dataset_name": "All datasets"}],
            "filters": [],
            "trendlines": [],
            "zone_names": [],
            "selected_depths": [],
        },
    }))

    result = invoke_tool("open_crossplot", {"well_ids": ["31/2-7"]})

    assert result["action"] == "update_crossplot"
    assert result["params"]["chart_id"] == "chart-1"
    assert result["params"]["dataset_mode"] == "append"
    assert result["well_ids"] == [seeded_crossplot_project["well2_id"]]
    assert result["params"]["datasets"][0]["well_name"] == "31/2-7"


@pytest.mark.asyncio
async def test_runtime_appends_same_information_to_active_crossplot(crossplot_client, seeded_crossplot_project):
    active = get_active_project()
    agent_context_service.put(UIStateSnapshot.model_validate({
        "snapshot_id": "snap-crossplot-runtime-follow-up",
        "created_at": "2026-05-30T00:00:00Z",
        "source": "send_atomic",
        "project_context": {"project_id": active["project_id"], "active_view": "analysis"},
        "crossplot_context": {
            "chart_id": "chart-1",
            "chart_name": "NPHI vs RHOB",
            "x_curve": {"curve_id": seeded_crossplot_project["curve_ids"]["NEU"], "curve_name": "NPHI"},
            "y_curve": {"curve_id": seeded_crossplot_project["curve_ids"]["DEN"], "curve_name": "RHOB"},
            "selected_well_ids": [seeded_crossplot_project["well_id"]],
            "selected_dataset_ids": [],
            "datasets": [{"selection_id": f"well:{seeded_crossplot_project['well_id']}", "well_id": seeded_crossplot_project["well_id"], "well_name": "15/9-19", "dataset_id": None, "dataset_name": "All datasets"}],
            "filters": [],
            "trendlines": [],
            "zone_names": [],
            "selected_depths": [],
        },
    }))
    events = []

    async def push(kind, payload):
        events.append((kind, payload))

    deps = AgentDeps(active["project_id"], {}, "thread-crossplot-follow-up", active["project_path"])
    await run_turn(
        {"provider_kind": "openrouter", "model": "demo", "api_key": "secret"},
        "add same information for well 31/2-7",
        deps,
        push,
    )

    ui_action = next(payload for kind, payload in events if kind == "ui_action")
    assistant = next(payload for kind, payload in events if kind == "assistant")
    assert ui_action["action"] == "update_crossplot"
    assert ui_action["params"]["chart_id"] == "chart-1"
    assert ui_action["params"]["dataset_mode"] == "append"
    assert ui_action["well_ids"] == [seeded_crossplot_project["well2_id"]]
    assert "Added the active crossplot scope for 1 well" in assistant["content"]


@pytest.mark.asyncio
async def test_runtime_updates_crossplot_endpoint_from_follow_up(crossplot_client, seeded_crossplot_project):
    active = get_active_project()
    agent_context_service.put(UIStateSnapshot.model_validate({
        "snapshot_id": "snap-crossplot-runtime-endpoint",
        "created_at": "2026-05-30T00:00:00Z",
        "source": "send_atomic",
        "project_context": {"project_id": active["project_id"], "active_view": "analysis"},
        "crossplot_context": {
            "chart_id": "chart-1",
            "chart_name": "NPHI RHOB Endpoints",
            "x_curve": {"curve_id": seeded_crossplot_project["curve_ids"]["NEU"], "curve_name": "NPHI"},
            "y_curve": {"curve_id": seeded_crossplot_project["curve_ids"]["DEN"], "curve_name": "RHOB"},
            "selected_well_ids": [seeded_crossplot_project["well_id"]],
            "selected_dataset_ids": [],
            "datasets": [],
            "filters": [],
            "trendlines": [],
            "zone_names": [],
            "endpoint_lines": [{
                "line_id": "line-1",
                "label": "15/9-19 / Full interval",
                "points": [{"point_id": "nphi_shale:rhob_shale", "label": "shale", "x": 0.35, "y": 2.7, "x_param_id": "nphi_shale", "y_param_id": "rhob_shale"}],
            }],
            "selected_depths": [],
        },
    }))
    events = []

    async def push(kind, payload):
        events.append((kind, payload))

    deps = AgentDeps(active["project_id"], {}, "thread-crossplot-endpoint", active["project_path"])
    await run_turn(
        {"provider_kind": "openrouter", "model": "demo", "api_key": "secret"},
        "can you change nphi shale endpoint to 0.45 for all the wells in the crossplot?",
        deps,
        push,
    )

    ui_action = next(payload for kind, payload in events if kind == "ui_action")
    assistant = next(payload for kind, payload in events if kind == "assistant")
    assert ui_action["action"] == "update_crossplot_endpoint"
    assert ui_action["params"]["chart_id"] == "chart-1"
    assert ui_action["params"]["input_term"] == "nphi"
    assert ui_action["params"]["endpoint_term"] == "shale"
    assert ui_action["params"]["value"] == 0.45
    assert "Updated the nphi shale endpoint to 0.45 for all wells" in assistant["content"]


def test_add_crossplot_trendline_uses_active_crossplot_context(crossplot_client, seeded_crossplot_project):
    active = get_active_project()
    agent_context_service.put(UIStateSnapshot.model_validate({
        "snapshot_id": "snap-crossplot",
        "created_at": "2026-05-30T00:00:00Z",
        "source": "send_atomic",
        "project_context": {"project_id": active["project_id"], "active_view": "analysis"},
        "crossplot_context": {
            "chart_id": "chart-1",
            "chart_name": "Density Neutron",
            "x_curve": {"curve_id": seeded_crossplot_project["curve_ids"]["NEU"], "curve_name": "NEU"},
            "y_curve": {"curve_id": seeded_crossplot_project["curve_ids"]["DEN"], "curve_name": "DEN"},
            "selected_well_ids": [seeded_crossplot_project["well_id"]],
            "selected_dataset_ids": [],
            "datasets": [],
            "filters": [],
            "trendlines": [],
            "zone_names": [],
            "selected_depths": [],
        },
    }))

    result = invoke_tool("add_crossplot_trendline", {"chart_id": "chart-1", "kind": "linear"})

    assert result["action"] == "add_crossplot_trendline"
    assert result["params"]["chart_id"] == "chart-1"
    assert result["params"]["trendline"]["type"] == "linear"
    assert result["params"]["trendline"]["trendline_id"]


def test_set_crossplot_endpoint_returns_active_chart_ui_action(crossplot_client, seeded_crossplot_project):
    active = get_active_project()
    agent_context_service.put(UIStateSnapshot.model_validate({
        "snapshot_id": "snap-crossplot-endpoint",
        "created_at": "2026-05-30T00:00:00Z",
        "source": "send_atomic",
        "project_context": {"project_id": active["project_id"], "active_view": "analysis"},
        "crossplot_context": {
            "chart_id": "chart-1",
            "chart_name": "NPHI RHOB Endpoints",
            "x_curve": {"curve_id": seeded_crossplot_project["curve_ids"]["NEU"], "curve_name": "NPHI"},
            "y_curve": {"curve_id": seeded_crossplot_project["curve_ids"]["DEN"], "curve_name": "RHOB"},
            "selected_well_ids": [seeded_crossplot_project["well_id"]],
            "selected_dataset_ids": [],
            "datasets": [],
            "filters": [],
            "trendlines": [],
            "zone_names": [],
            "endpoint_lines": [{
                "line_id": "line-1",
                "label": "15/9-19 / Full interval",
                "points": [{"point_id": "nphi_shale:rhob_shale", "label": "shale", "x": 0.35, "y": 2.7, "x_param_id": "nphi_shale", "y_param_id": "rhob_shale"}],
            }],
            "selected_depths": [],
        },
    }))

    result = invoke_tool("set_crossplot_endpoint", {
        "input_term": "NPHI",
        "endpoint_term": "shale",
        "value": 0.45,
    })

    assert result["action"] == "update_crossplot_endpoint"
    assert result["params"]["chart_id"] == "chart-1"
    assert result["params"]["input_term"] == "NPHI"
    assert result["params"]["endpoint_term"] == "shale"
    assert result["params"]["value"] == 0.45
    assert result["params"]["scope"] == "all"
