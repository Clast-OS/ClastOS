from tests.agent_tool_runtime import invoke_tool
from tests.workflow_fixtures import workflow_client  # noqa: F401


def test_execute_tool_calculate_vshale_returns_table_ready_results(workflow_client):
    result = invoke_tool("calculate_vshale", {"gr_min": 10, "gr_max": 100, "well_ids": ["all"]})
    assert result["status"] == "success"
    assert result["wells_processed"] == 2
    assert result["curves_created"] == 2
    assert {"well_name", "dataset_name", "method", "gr_min_used", "gr_max_used", "point_count"} <= set(
        result["results"][0]
    )


def test_execute_tool_calculate_vshale_accepts_well_name_alias(workflow_client):
    well = invoke_tool("list_wells", {})["wells"][0]
    result = invoke_tool("calculate_vshale", {"gr_min": 10, "gr_max": 100, "well_name": well["well_name"]})
    assert result["status"] == "success"
    assert result["wells_processed"] == 1
    assert result["results"][0]["well_name"] == well["well_name"]
