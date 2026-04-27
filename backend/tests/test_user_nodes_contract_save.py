from tests.workflow_fixtures import workflow_client  # noqa: F401


def test_project_contract_save_writes_and_returns_record(workflow_client, tmp_path):
    node_dir = tmp_path / "workflow_project" / "UserNodes" / "calc"
    node_dir.mkdir(parents=True)
    (node_dir / "logic.py").write_text(
        "def run(context, inputs, params):\n    return {'summary': {'ok': True}}\n",
        encoding="utf-8",
    )
    (node_dir / "doc.md").write_text("# Calc\n", encoding="utf-8")

    res = workflow_client.post("/user-nodes/project-contracts", json={
        "id": "calc",
        "name": "Calculator",
        "python_path": "logic.py",
        "wiki_page_path": "doc.md",
        "active": True,
        "outputs": [{"id": "summary", "label": "Summary", "type": "Summary"}],
    })

    assert res.status_code == 200
    data = res.json()
    assert data["id"] == "calc"
    assert data["valid"] is True
    assert data["scope"] == "project"
    assert (node_dir / "calc.node.json").exists()


def test_project_contract_save_rejects_unsafe_ids(workflow_client):
    res = workflow_client.post("/user-nodes/project-contracts", json={
        "id": "../bad",
        "name": "Bad",
        "python_path": "logic.py",
    })

    assert res.status_code == 400
    assert "Node id" in res.json()["detail"]
