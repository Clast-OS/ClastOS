from __future__ import annotations
import json
import uuid
from pathlib import Path
from database.connection import get_db
from tests.workflow_fixtures import workflow_client  # noqa: F401
def test_multi_requirement_scope_feeds_user_node(workflow_client, tmp_path, monkeypatch):
    root = tmp_path / "nodes"
    _write_node(root / "multi", "multi_curve")
    monkeypatch.setenv("CLASTOS_USER_NODE_LIBRARY", str(root))
    with get_db.locked_connection() as conn:
        well_id = _seed_rhob(conn)
    spec = {
        "name": "Multi Input",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config(well_id)},
            {"id": "user", "type": "user_node:multi_curve", "config": {"userNodeId": "multi_curve"}},
        ],
        "edges": [{"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "user", "targetPortId": "scope"}],
    }
    res = workflow_client.post("/workflow/run", json={"spec": spec})
    data = res.json()
    assert res.status_code == 200
    assert data["nodes"][1]["error"] is None, data["nodes"][1]["error"]
    assert data["status"] == "done", data
    scope = data["nodes"][0]["outputs"]["scope"]
    assert scope["contract_version"] == "1.1"
    assert len(scope["requirements"]) == 2
    assert {row["curve_name"] for row in scope["resolved"]} == {"GAMMA", "RHOB"}
    assert data["nodes"][1]["outputs"]["summary"]["rhob_dataset_type"] == "log"
def _scope_config(well_id: str) -> dict:
    return {
        "requirements": [
            {"axis": "measurement", "value": "gamma_ray", "source": "test"},
            {"axis": "mnemonic", "value": "RHOB", "source": "test"},
        ],
        "selection": {
            "well_ids": [well_id],
            "dataset_name_filter": ["FINAL"],
            "curve_name_filter": ["GAMMA", "RHOB"],
            "interval": {"mode": "full_dataset", "zonation_dataset_id": None, "zone_ids": []},
        },
    }
def _write_node(root: Path, node_id: str) -> None:
    root.mkdir(parents=True, exist_ok=True)
    (root / "logic.py").write_text(_body(), encoding="utf-8")
    (root / "doc.md").write_text("# Multi\n", encoding="utf-8")
    contract = {"id": node_id, "name": "Multi", "version": "1.0.0",
                "python_path": "logic.py", "wiki_page_path": "doc.md", "active": True,
                "inputs": [{"id": "gr", "label": "GR", "type": "Curve",
                            "requirements": {"measurements": ["gamma_ray"]}},
                           {"id": "rhob", "label": "RHOB", "type": "Curve",
                            "requirements": {"curve_names": ["RHOB"]}}],
                "outputs": [{"id": "summary", "label": "Summary", "type": "Summary"}]}
    (root / f"{node_id}.node.json").write_text(json.dumps(contract), encoding="utf-8")
def _body() -> str:
    return (
        "def run(context, inputs, params):\n"
        "    rhob = inputs['rhob']\n"
        "    return {'summary': {'rhob_curve': rhob['curve_name'], "
        "'rhob_dataset_type': rhob['dataset_type'], "
        "'rhob_samples': len(rhob['values'])}}\n"
    )
def _seed_rhob(conn) -> str:
    row = conn.execute("SELECT well_id, dataset_id, loaded_by FROM curves "
                       "WHERE curve_name = 'GAMMA' LIMIT 1").fetchone()
    curve_id = str(uuid.uuid4())
    conn.execute("INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, "
                 "curve_name_original, curve_type, unit_original, unit, depth_from, "
                 "depth_to, point_count, loaded_by) VALUES (?, ?, ?, 'RHOB', "
                 "'RHOB', 'raw', 'g/cc', 'g/cc', 1000, 1001, 3, ?)",
                 [curve_id, row[1], row[0], row[2]])
    for idx, value in enumerate([2.35, 2.4, 2.45]):
        depth = 1000.0 + (idx * 0.5)
        conn.execute("INSERT INTO curve_data VALUES (?, ?, ?, ?, ?, 'g/cc', 0)",
                     [curve_id, depth, depth, value, value])
    return row[0]
