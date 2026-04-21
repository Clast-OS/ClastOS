from agent.langgraph_runtime import SYSTEM_PROMPT
from agent.tool_defs import TOOL_KINDS, manifest, tool_schemas


def _calculate_vshale_schema() -> dict:
    return next(
        schema["function"]
        for schema in tool_schemas()
        if schema["function"]["name"] == "calculate_vshale"
    )


def test_manifest_and_kind_include_calculate_vshale():
    names = {item["name"] for item in manifest()}
    assert "calculate_vshale" in names
    assert TOOL_KINDS["calculate_vshale"] == "write"


def test_calculate_vshale_schema_uses_typed_fields():
    params = _calculate_vshale_schema()["parameters"]
    assert params["properties"]["gr_min"]["type"] == "number"
    assert params["properties"]["gr_max"]["type"] == "number"
    assert params["properties"]["well_names_or_ids"]["type"] == "array"
    assert "well name or UUID" in params["properties"]["well_names_or_ids"]["description"]
    assert params["properties"]["output_dataset"]["default"] == "Vsh_Results"


def test_system_prompt_prefers_operator_tools():
    assert "calculate_*" in SYSTEM_PROMPT
    assert "standard petrophysics requests like Vshale" in SYSTEM_PROMPT
    assert "call `calculate_vshale` directly" in SYSTEM_PROMPT
    assert "Gather first" not in SYSTEM_PROMPT
    assert "For GR-based Vshale" not in SYSTEM_PROMPT
