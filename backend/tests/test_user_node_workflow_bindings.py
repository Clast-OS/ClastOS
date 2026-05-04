from __future__ import annotations

import uuid
from database.connection import get_db
from services.user_nodes.models import NodeInput, NodeRequirement
from services.user_nodes.record import UserNodeRecord
from services.user_nodes.workflow_input import build_workflow_request
from tests.workflow_fixtures import workflow_client  # noqa: F401


def test_workflow_binding_maps_multiple_typed_inputs(workflow_client):
    with get_db.locked_connection() as conn:
        gr, rhob = _seed_rhob(conn)
        node = _node()
        request = build_workflow_request(conn, node, {"resolved": [gr, rhob]}, {})

    inputs = request["inputs"]
    assert inputs["gr"]["curve_name"] == "GAMMA"
    assert inputs["rhob"]["values"] == [2.35, 2.4, 2.45]
    assert inputs["well"]["well_name"] == "A-1"
    assert inputs["dataset"]["dataset_type"] == "log"
    assert inputs["project"]["unit_system"] == "m"
    assert inputs["frame"]["columns"] == ["depth", "GAMMA", "RHOB"]


def _node() -> UserNodeRecord:
    return UserNodeRecord(
        id="multi_bind",
        name="Multi Bind",
        category="User",
        scope="global",
        version="1.0.0",
        code_hash=None,
        python_entry="run",
        python_path="logic.py",
        contract_path="node.json",
        inputs=[
            _input("gr", "Curve", measurements=["gamma_ray"]),
            _input("rhob ", "Curve", curve_names=["RHOB"]),
            _input("well", "Well"),
            _input("dataset", "Dataset", curve_names=["RHOB"]),
            _input("project", "Project"),
            _input("frame", "DataFrame", dataset_types=["log"], multiple=True),
        ],
        active=True,
        valid=True,
        agent_execution_permission="run_with_approval",
        agent_visible=True,
    )


def _input(input_id: str, kind: str, multiple: bool = False, **req) -> NodeInput:
    return NodeInput(id=input_id, label=input_id.upper(), type=kind,
                     multiple=multiple, requirements=NodeRequirement(**req))


def _seed_rhob(conn) -> tuple[dict, dict]:
    row = conn.execute(
        "SELECT c.curve_id, c.well_id, c.dataset_id, c.loaded_by, w.well_name, d.dataset_name "
        "FROM curves c JOIN wells w ON c.well_id = w.well_id "
        "JOIN datasets d ON c.dataset_id = d.dataset_id WHERE c.curve_name = 'GAMMA' LIMIT 1"
    ).fetchone()
    curve_id = str(uuid.uuid4())
    conn.execute(
        "INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_name_original, "
        "curve_type, unit_original, unit, depth_from, depth_to, point_count, loaded_by) "
        "VALUES (?, ?, ?, 'RHOB', 'RHOB', 'raw', 'g/cc', 'g/cc', 1000, 1001, 3, ?)",
        [curve_id, row[2], row[1], row[3]],
    )
    for idx, value in enumerate([2.35, 2.4, 2.45]):
        depth = 1000.0 + (0.5 * idx)
        conn.execute(
            "INSERT INTO curve_data VALUES (?, ?, ?, ?, ?, 'g/cc', 0)",
            [curve_id, depth, depth, value, value],
        )
    base = {"well_id": row[1], "well_name": row[4], "dataset_id": row[2],
            "dataset_name": row[5], "dataset_type": "log"}
    gr = {**base, "curve_id": row[0], "curve_name": "GAMMA", "measurement": "gamma_ray"}
    rhob = {**base, "curve_id": curve_id, "curve_name": "RHOB", "measurement": "bulk_density"}
    return gr, rhob
