from __future__ import annotations

import uuid

from database.connection import get_db
from tests.workflow_fixtures import workflow_client  # noqa: F401


def test_vshale_filters_shared_scope_to_gamma_requirement(workflow_client):
    with get_db.locked_connection() as conn:
        well_id = _seed_rhob(conn)
    spec = {
        "name": "Shared Scope Vshale",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config(well_id)},
            {"id": "vsh", "type": "vshale", "config": {"writeEnabled": False}},
        ],
        "edges": [
            {
                "sourceNodeId": "scope",
                "sourcePortId": "scope",
                "targetNodeId": "vsh",
                "targetPortId": "scope",
            }
        ],
    }
    res = workflow_client.post("/workflow/run", json={"spec": spec})
    data = res.json()
    assert res.status_code == 200
    assert data["status"] == "done", data
    assert data["nodes"][1]["outputs"]["summary"]["curve_id"] != _rhob_id(data)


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


def _rhob_id(data: dict) -> str:
    scope = data["nodes"][0]["outputs"]["scope"]
    return next(row["curve_id"] for row in scope["resolved"] if row["curve_name"] == "RHOB")
