from agent.tool_exec import execute_tool
from tests.workflow_fixtures import workflow_client  # noqa: F401


def test_execute_tool_calculate_vshale_returns_table_ready_results(workflow_client):
    result = execute_tool("calculate_vshale", {"gr_min": 10, "gr_max": 100, "well_ids": ["all"]})
    assert result["status"] == "success"
    assert result["wells_processed"] == 2
    assert result["curves_created"] == 2
    assert {"well_name", "dataset_name", "method", "gr_min_used", "gr_max_used", "point_count"} <= set(
        result["results"][0]
    )
