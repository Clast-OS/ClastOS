from pathlib import Path

from tests.workflow_fixtures import workflow_client  # noqa: F401


def _write_node(root: Path, node_id: str, *, name: str, active: bool = True, body: str | None = None) -> None:
    root.mkdir(parents=True, exist_ok=True)
    (root / "logic.py").write_text(
        body or "def run(context, inputs, params):\n    return {'summary': {}}\n",
        encoding="utf-8",
    )
    (root / "doc.md").write_text("# Node\n", encoding="utf-8")
    (root / f"{node_id}.node.json").write_text(
        (
            '{"id":"%s","name":"%s","version":"1.0.0","python_path":"logic.py",'
            '"wiki_page_path":"doc.md","active":%s,'
            '"inputs":[{"id":"gr","label":"GR","type":"Curve"}],'
            '"outputs":[{"id":"vsh","label":"Vshale","type":"Curve","unit":"v/v"}],'
            '"params":[{"id":"gr_min","label":"GR Min","type":"number","default":10}]}'
        ) % (node_id, name, str(active).lower()),
        encoding="utf-8",
    )


def test_user_nodes_endpoint_lists_global_and_project(workflow_client, tmp_path, monkeypatch):
    global_root = tmp_path / "global_nodes"
    project_root = tmp_path / "workflow_project" / "UserNodes"
    _write_node(global_root / "vsh", "vshale_user", name="Global Vshale")
    _write_node(project_root / "vsh", "vshale_user", name="Project Vshale")
    _write_node(global_root / "draft", "draft_node", name="Draft", active=False)
    monkeypatch.setenv("CLASTOS_USER_NODE_LIBRARY", str(global_root))

    res = workflow_client.get("/user-nodes")

    assert res.status_code == 200
    nodes = {item["id"]: item for item in res.json()["nodes"]}
    assert nodes["vshale_user"]["name"] == "Project Vshale"
    assert nodes["vshale_user"]["scope"] == "project"
    assert nodes["vshale_user"]["agent_visible"] is True
    assert nodes["draft_node"]["agent_visible"] is False


def test_user_nodes_endpoint_reports_invalid_python(workflow_client, tmp_path, monkeypatch):
    root = tmp_path / "global_nodes"
    root.mkdir()
    (root / "bad.py").write_text("def other():\n    return None\n", encoding="utf-8")
    (root / "bad.node.json").write_text(
        '{"id":"bad","name":"Bad","python_path":"bad.py","active":true}',
        encoding="utf-8",
    )
    monkeypatch.setenv("CLASTOS_USER_NODE_LIBRARY", str(root))

    res = workflow_client.get("/user-nodes/bad")

    assert res.status_code == 200
    assert res.json()["valid"] is False
    assert "entrypoint" in res.json()["errors"][0]


def test_active_valid_user_node_without_wiki_is_agent_visible(workflow_client, tmp_path, monkeypatch):
    root = tmp_path / "global_nodes"
    root.mkdir()
    (root / "logic.py").write_text(
        '"""ClastOS user node skill.\n\nIntent: test\n"""\n'
        "def run(context, inputs, params):\n    return {'summary': {}}\n",
        encoding="utf-8",
    )
    (root / "skill.node.json").write_text(
        '{"id":"skill","name":"Skill","python_path":"logic.py","active":true}',
        encoding="utf-8",
    )
    monkeypatch.setenv("CLASTOS_USER_NODE_LIBRARY", str(root))

    res = workflow_client.get("/user-nodes", params={"agent_visible_only": True})

    assert res.status_code == 200
    assert [node["id"] for node in res.json()["nodes"]] == ["skill"]
