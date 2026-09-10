from __future__ import annotations

import json
import uuid
from pathlib import Path

from database.connection import get_db
from tests.workflow_fixtures import workflow_client  # noqa: F401


def test_shared_scope_is_filtered_per_target(workflow_client, tmp_path, monkeypatch):
    root = tmp_path / "nodes"
    _write_node(root / "sp_user", "sp_user")
    monkeypatch.setenv("CLASTOS_USER_NODE_LIBRARY", str(root))
    with get_db.locked_connection() as conn:
        well_id = _seed_sp(conn)
    spec = {
        "name": "Shared Scope",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config(well_id)},
            {"id": "vsh", "type": "vshale", "config": {"writeEnabled": False}},
            {"id": "sp", "type": "user_node:sp_user", "config": {"userNodeId": "sp_user"}},
        ],
        "edges": [
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "vsh", "targetPortId": "scope"},
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "sp", "targetPortId": "scope"},
        ],
    }
    res = workflow_client.post("/workflow/run", json={"spec": spec})
    data = res.json()
    assert res.status_code == 200
    assert data["status"] == "done", data
    assert data["nodes"][1]["outputs"]["summary"]["curve_id"] != _sp_id(data)
    assert data["nodes"][2]["outputs"]["summary"]["sp_curve"] == "SP"


def _scope_config(well_id: str) -> dict:
    return {
        "requirements": [
            {"axis": "measurement", "value": "gamma_ray", "source": "test"},
            {"axis": "mnemonic", "value": "SP", "source": "test"},
        ],
        "selection": {
            "well_ids": [well_id],
            "dataset_name_filter": ["FINAL"],
            "curve_name_filter": ["GAMMA", "SP"],
            "interval": {"mode": "full_dataset", "zonation_dataset_id": None, "zone_ids": []},
        },
    }


def _write_node(root: Path, node_id: str) -> None:
    root.mkdir(parents=True, exist_ok=True)
    (root / "logic.py").write_text(
        "def run(context, inputs, params):\n"
        "    sp = inputs['sp']\n"
        "    return {'curves': [{'name': 'SP_PASS', 'depth': sp['depth'], 'values': sp['values'], 'unit': 'mV', 'well_id': sp['well_id'], 'dataset_id': sp['dataset_id'], 'source_curve_id': sp['curve_id']}], 'summary': {'sp_curve': sp['curve_name']}}\n",
        encoding="utf-8",
    )
    (root / "doc.md").write_text("# SP\n", encoding="utf-8")
    contract = {"id": node_id, "name": "SP User", "version": "1.0.0", "python_path": "logic.py", "wiki_page_path": "doc.md", "active": True, "inputs": [{"id": "sp", "label": "SP", "type": "Curve", "requirements": {"curve_names": ["SP"]}}], "outputs": [{"id": "curve", "label": "SP_PASS", "type": "Curve", "unit": "mV"}, {"id": "summary", "label": "Summary", "type": "Summary"}]}
    (root / f"{node_id}.node.json").write_text(json.dumps(contract), encoding="utf-8")


def _seed_sp(conn) -> str:
    row = conn.execute("SELECT well_id, dataset_id, loaded_by FROM curves WHERE curve_name = 'GAMMA' LIMIT 1").fetchone()
    curve_id = str(uuid.uuid4())
    conn.execute("INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_name_original, curve_type, unit_original, unit, depth_from, depth_to, point_count, loaded_by) VALUES (?, ?, ?, 'SP', 'SP', 'raw', 'mV', 'mV', 1000, 1001, 3, ?)", [curve_id, row[1], row[0], row[2]])
    for idx, value in enumerate([-50.0, -20.0, 0.0]):
        depth = 1000.0 + (idx * 0.5)
        conn.execute("INSERT INTO curve_data VALUES (?, ?, ?, ?, ?, 'mV', 0)", [curve_id, depth, depth, value, value])
    return row[0]


def _sp_id(data: dict) -> str:
    scope = data["nodes"][0]["outputs"]["scope"]
    return next(row["curve_id"] for row in scope["resolved"] if row["curve_name"] == "SP")
