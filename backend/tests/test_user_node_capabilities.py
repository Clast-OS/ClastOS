from pathlib import Path

from services.user_nodes.capabilities import list_capabilities, search_capabilities
from tests.workflow_fixtures import workflow_client  # noqa: F401


def test_capability_index_reads_contract_and_docstring(workflow_client, tmp_path):
    root = tmp_path / "workflow_project" / "UserNodes" / "sp_vsh"
    _node(root, doc=True)

    rows = list_capabilities()

    item = next(row for row in rows if row["node_id"] == "sp_vsh")
    assert item["intent"] == "calculate_volume_of_shale"
    assert item["method"] == "spontaneous_potential"
    assert item["supports_per_zone"] is True
    assert item["output_measurements"] == ["volume_of_shale"]


def test_capability_index_falls_back_without_docstring(workflow_client, tmp_path):
    root = tmp_path / "workflow_project" / "UserNodes" / "basic"
    _node(root, doc=False)

    item = next(row for row in list_capabilities() if row["node_id"] == "sp_vsh")

    assert item["intent"] == "calculate_volume_of_shale"
    assert item["skill_doc"]["confidence"] == "low"
    assert search_capabilities({"output_measurement": "volume_of_shale"})


def _node(root: Path, doc: bool) -> None:
    root.mkdir(parents=True)
    source = '"""ClastOS user node skill.\n\nIntent: calculate_volume_of_shale\nMethod: spontaneous_potential\nScope: full_interval, per_zone\n"""\n' if doc else ""
    (root / "logic.py").write_text(source + "def run(context, inputs, params):\n    return {'summary': {}}\n")
    (root / "sp_vsh.node.json").write_text(
        '{"id":"sp_vsh","name":"SP Vsh","python_path":"logic.py","active":true,'
        '"outputs":[{"id":"vsh","label":"VSH","type":"Curve",'
        '"measurement":"volume_of_shale","unit":"v/v"}]}'
    )
