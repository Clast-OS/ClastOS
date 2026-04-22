import pytest
from pydantic import ValidationError

from agent.langgraph_runtime import SYSTEM_PROMPT
from agent.tool_defs import TOOL_KINDS, manifest, tool_schemas
from services.petrophysics_operator import VshaleOperatorInput


def _calculate_vshale_schema() -> dict:
    return next(
        schema["function"]
        for schema in tool_schemas()
        if schema["function"]["name"] == "calculate_vshale"
    )


def test_manifest_and_kind_include_calculate_vshale():
    names = {item["name"] for item in manifest()}
    assert "calculate_vshale" in names
    assert TOOL_KINDS["calculate_vshale"] == "operator"


def test_calculate_vshale_schema_uses_typed_fields():
    params = _calculate_vshale_schema()["parameters"]
    assert params["properties"]["gr_min"]["type"] == "number"
    assert params["properties"]["gr_max"]["type"] == "number"
    assert params["properties"]["well_names_or_ids"]["type"] == "array"
    assert params["properties"]["well_names_or_ids"]["minItems"] == 1
    assert "Required." in params["properties"]["well_names_or_ids"]["description"]
    assert params["properties"]["output_dataset"]["default"] == "Vsh_Results"
    assert "well_names_or_ids" in params["required"]


def test_calculate_vshale_rejects_empty_well_list():
    with pytest.raises(ValidationError):
        VshaleOperatorInput.model_validate({
            "gr_min": 10,
            "gr_max": 100,
            "well_names_or_ids": [],
        })


def test_calculate_vshale_accepts_all_wells_token():
    assert VshaleOperatorInput.model_validate({
        "gr_min": 10, "gr_max": 100, "well_names_or_ids": ["all"],
    }).well_names_or_ids == ["all"]


def test_system_prompt_prefers_operator_tools():
    assert "call `calculate_vshale` directly" in SYSTEM_PROMPT
    assert "scope_oracle" not in SYSTEM_PROMPT
    assert "WorkflowSpec" not in SYSTEM_PROMPT
    assert "Gathering Information" not in SYSTEM_PROMPT
