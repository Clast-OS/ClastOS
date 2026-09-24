from agent.context_prompt import build_ui_context
from fastapi.testclient import TestClient

from agent.deps import AgentDeps
from main import app
from services.agent_context import agent_context_service

client = TestClient(app)

PAYLOAD = {
    "snapshot_id": "snap-1",
    "created_at": "2026-05-18T00:00:00Z",
    "source": "send_atomic",
    "project_context": {"project_id": "project-1", "active_view": "wellCanvas", "data_directory": "/data/logs"},
    "active_hierarchy": {"well_id": "well-1", "well_name": "CRAIGS", "selected_curve_id": "curve-1", "selected_curve_name": "GR"},
    "viewport_state": {
        "visible_curve_ids": ["curve-1", "curve-2"],
        "track_scales": {"inst-1": {"curve_id": "curve-1", "curve_name": "GR", "min": 0.0, "max": 150.0, "unit": "gAPI", "scale_type": "linear", "reversed": False}},
        "depth_range": {"top": 1000.0, "base": 1100.0, "unit": "ft"},
    },
    "selection_context": {
        "properties_type": "curve",
        "properties_target_id": "curve-1",
        "selected_depth_range": {"top": 1020.0, "base": 1040.0, "unit": "ft"},
    },
    "app_lifecycle": {"is_dirty": True, "pending_edits_exist": True},
}


def test_agent_context_round_trip():
    client.post("/agent/context/reset", json={})
    put = client.put("/agent/context", json=PAYLOAD)
    assert put.status_code == 200
    data = client.get("/agent/context").json()["snapshot"]
    assert data["active_hierarchy"]["well_name"] == "CRAIGS"
    assert data["viewport_state"]["depth_range"]["unit"] == "ft"


def test_agent_context_reset_clears_snapshot():
    client.put("/agent/context", json=PAYLOAD)
    client.post("/agent/context/reset", json={})
    assert client.get("/agent/context").json()["snapshot"] is None


def test_live_ui_snapshot_formats_for_runtime_injection():
    client.post("/agent/context/reset", json={})
    client.put("/agent/context", json=PAYLOAD)
    deps = AgentDeps("project-1", {}, "thread-1", None)
    snapshot = agent_context_service.get_for_project(deps.project_id)
    text = build_ui_context(snapshot) if snapshot else ""
    assert "Live UI context:" in text
    assert "Selected curve: GR" in text
    assert "Selected interval: 1020.0 to 1040.0 ft" in text
    assert "Data directory: /data/logs" in text


def test_live_ui_snapshot_formats_active_crossplot_with_well_names():
    client.post("/agent/context/reset", json={})
    payload = {
        **PAYLOAD,
        "project_context": {"project_id": "project-1", "active_view": "analysis"},
        "crossplot_context": {
            "chart_id": "chart-1",
            "chart_name": "RHOB vs NPHI",
            "x_curve": {"curve_id": "curve-rhob", "curve_name": "RHOB"},
            "y_curve": {"curve_id": "curve-nphi", "curve_name": "NPHI"},
            "color_curve": None,
            "color_by": "well",
            "interval_mode": "full",
            "zone_dataset_name": None,
            "zone_names": [],
            "selection_tool": "brush",
            "selected_well_ids": ["well-1", "well-2"],
            "selected_dataset_ids": [],
            "datasets": [
                {"selection_id": "well:well-1", "well_id": "well-1", "well_name": "L05-07", "dataset_id": None, "dataset_name": "All datasets"},
                {"selection_id": "well:well-2", "well_id": "well-2", "well_name": "L05-06", "dataset_id": None, "dataset_name": "All datasets"},
            ],
            "filters": [],
            "trendlines": [],
            "selected_depths": [],
        },
    }
    client.put("/agent/context", json=payload)
    deps = AgentDeps("project-1", {}, "thread-2", None)
    snapshot = agent_context_service.get_for_project(deps.project_id)
    text = build_ui_context(snapshot) if snapshot else ""
    assert "Active crossplot:" in text
    assert "Wells: L05-07, L05-06" in text
    assert "Datasets: L05-07 / All datasets; L05-06 / All datasets" in text
