"""Ontology agent tools over the seeded workflow project."""
from tests.agent_tool_runtime import invoke_tool
from tests.workflow_fixtures import workflow_client  # noqa: F401


def test_ontology_well_search_matches_list_wells(workflow_client) -> None:
    wells = invoke_tool("list_wells", {})["wells"]
    listed = {well["well_id"] for well in wells}
    searched = {
        obj["object_id"]
        for obj in invoke_tool(
            "search_ontology_objects",
            {"object_type": "well", "query": "", "limit": 50},
        )["objects"]
    }
    assert listed == searched
    assert len(listed) >= 2
    assert {"A-1", "B-1"} <= {well["well_name"] for well in wells}


def test_ontology_dataset_links_match_list_datasets(workflow_client) -> None:
    well_id = invoke_tool("list_wells", {})["wells"][0]["well_id"]
    via_tool = {ds["id"] for ds in invoke_tool("list_datasets", {"well_id": well_id})["datasets"]}
    via_links = {
        link["to_id"]
        for link in invoke_tool(
            "list_ontology_links", {"object_type": "well", "object_id": well_id}
        )["links"]
        if link["link_type"] in ("well-has-dataset", "well-has-zone-dataset")
    }
    assert via_tool == via_links
    assert via_tool, "seeded well must expose datasets through the ontology"


def test_ontology_unknown_well_returns_empty_datasets(workflow_client) -> None:
    assert invoke_tool("list_datasets", {"well_id": "missing"}) == {"datasets": []}
    assert invoke_tool(
        "get_ontology_object", {"object_type": "well", "object_id": "missing"}
    )["object"] is None


def test_ontology_curve_roundtrip(workflow_client) -> None:
    curves = invoke_tool(
        "search_ontology_objects",
        {"object_type": "curve", "query": "GAMMA", "limit": 5},
    )["objects"]
    assert curves, "seeded GAMMA curves must be searchable"
    found = invoke_tool(
        "get_ontology_object",
        {"object_type": "curve", "object_id": curves[0]["object_id"]},
    )["object"]
    assert found["label"] == "GAMMA"
    assert "Measurable" in found["interfaces"]
