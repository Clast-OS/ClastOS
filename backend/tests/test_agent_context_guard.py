import pytest
from pydantic_ai.exceptions import ModelRetry

from agent.context_models import UIStateSnapshot
from database.connection_project import get_active_project
from services.agent_context import agent_context_service
from tests.agent_tool_runtime import invoke_tool
from tests.test_agent_add_curve_to_canvas import _seed_sp_canvas
from tests.workflow_fixtures import workflow_client  # noqa: F401


@pytest.fixture(autouse=True)
def clear_agent_context():
    agent_context_service.reset()
    yield
    agent_context_service.reset()


def _put_snapshot(project_id: str, **active) -> None:
    agent_context_service.put(UIStateSnapshot.model_validate({
        "snapshot_id": "snap-ctx", "created_at": "2026-05-20T00:00:00Z", "source": "send_atomic",
        "project_context": {"project_id": project_id},
        "active_hierarchy": active,
    }))


def test_add_curve_to_canvas_uses_live_ui_context(workflow_client):
    active = get_active_project()
    canvas_id, well_id = _seed_sp_canvas()
    _put_snapshot(active["project_id"], well_id=well_id, canvas_id=canvas_id)
    result = invoke_tool("add_curve_to_canvas", {"curve_name": "GR", "reference_curve": "SP"})
    assert result["status"] == "added"
    assert result["params"]["canvas_id"] == canvas_id


def test_create_zone_dataset_uses_active_well_context(workflow_client):
    active = get_active_project()
    well_id = invoke_tool("list_wells", {})["wells"][0]["well_id"]
    _put_snapshot(active["project_id"], well_id=well_id)
    result = invoke_tool("create_zone_dataset", {"name": "Ctx Zones", "envelope_top_md": 1000.0, "envelope_base_md": 1002.0})
    assert result["status"] == "success"
    assert result["slots"][0]["zone_name"] == "Zone 1"
    assert result["action"] == "sync_zone_dataset"
    names = [row["name"] for row in invoke_tool("list_zone_datasets", {"well_id": well_id})["zone_datasets"]]
    assert "Ctx Zones" in names


def test_delete_zone_dataset_without_context_fails_cleanly(workflow_client):
    with pytest.raises(ModelRetry, match="active zone dataset"):
        invoke_tool("delete_zone_dataset", {})


def test_project_mismatch_ignores_stale_ui_context(workflow_client):
    well_id = invoke_tool("list_wells", {})["wells"][0]["well_id"]
    _put_snapshot("other-project", well_id=well_id)
    with pytest.raises(ModelRetry, match="active well"):
        invoke_tool("create_zone_dataset", {"name": "Mismatch"})


def test_create_zone_dataset_accepts_zone_kind_and_well_name(workflow_client):
    well = invoke_tool("list_wells", {})["wells"][0]
    result = invoke_tool("create_zone_dataset", {
        "well_id": well["well_name"], "name": "Prompt Zones", "kind": "zone",
        "envelope_top_md": 1000.0, "envelope_base_md": 1002.0,
    })
    assert result["status"] == "success"
    assert result["kind"] == "zonation"
    assert result["slots"][0]["zone_name"] == "Zone 1"
