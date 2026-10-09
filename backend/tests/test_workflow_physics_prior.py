from __future__ import annotations

from database.connection import get_db
from tests.test_workflow_regressor import _scope_config, _seed_regressor_features
from tests.workflow_fixtures import workflow_client  # noqa: F401


def _density_scope_config(well_ids: list[str], with_target: bool = True) -> dict:
    config = _scope_config(well_ids)
    config["requirements"] = [
        {"axis": "measurement", "value": "bulk_density", "source": "physics_hint"},
    ]
    config["selection"]["curve_name_filter"] = ["RHOB"]
    if with_target:
        config["requirements"].append({"axis": "mnemonic", "value": "DT", "source": "physics_hint"})
        config["selection"]["curve_name_filter"].append("DT")
    return config


def _physics_spec(well_ids: list[str], config: dict, with_target: bool = True) -> dict:
    return {
        "name": "Physics Prior Workflow",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _density_scope_config(well_ids, with_target)},
            {"id": "prior", "type": "physics_prior", "config": config},
        ],
        "edges": [
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "prior", "targetPortId": "scope"},
        ],
    }


def test_physics_prior_calibrated_writes_baselines(workflow_client):
    """Calibrated Gardner fits on target rows and writes one baseline curve
    per well, with overlap scores where measured target exists."""
    wells = _seed_regressor_features()
    spec = _physics_spec([w["id"] for w in wells], {})

    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "done", data
    outputs = data["nodes"][1]["outputs"]
    assert outputs["summary"]["total_wells"] == 2
    for well_summary in outputs["summary"]["wells"]:
        assert well_summary["mode"] == "calibrated"
        assert well_summary["valid_count"] > 0
        assert well_summary["overlap_count"] > 0
        assert isinstance(well_summary["rmse"], float)
    assert outputs["result"][0]["curve_name"] == "DT_GARDNER"

    with get_db.locked_connection() as conn:
        rows = conn.execute(
            "SELECT COUNT(*) FROM curves WHERE curve_name = 'DT_GARDNER' AND is_active = TRUE"
        ).fetchone()
    assert rows[0] == 2


def test_physics_prior_classic_needs_no_target(workflow_client):
    """Classic mode uses textbook constants: no target in scope, no overlap
    scores, still versioned curves."""
    wells = _seed_regressor_features()
    spec = _physics_spec([w["id"] for w in wells], {"mode": "classic"}, with_target=False)

    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "done", data
    summary = data["nodes"][1]["outputs"]["summary"]
    assert summary["total_wells"] == 2
    assert summary["wells"][0]["calibration"] == {"alpha": 0.23, "beta": 0.25}
    assert "overlap_count" not in summary["wells"][0]


def test_physics_prior_missing_density_fails_clearly(workflow_client):
    """No density curve in scope refuses with guidance, not a KeyError."""
    wells = _seed_regressor_features()
    config = _scope_config([w["id"] for w in wells])
    spec = {
        "name": "Physics Prior No Density",
        "nodes": [
            {"id": "scope", "type": "scope", "config": config},
            {"id": "prior", "type": "physics_prior", "config": {}},
        ],
        "edges": [
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "prior", "targetPortId": "scope"},
        ],
    }
    # Narrow the scope to non-density curves only.
    spec["nodes"][0]["config"]["requirements"] = [
        {"axis": "measurement", "value": "gamma_ray", "source": "physics_hint"},
    ]
    spec["nodes"][0]["config"]["selection"]["curve_name_filter"] = ["GRX"]

    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "error", data
    assert "density" in data["nodes"][1]["error"]["message"]


def test_physics_prior_rejects_unknown_mode(workflow_client):
    wells = _seed_regressor_features()
    spec = _physics_spec([w["id"] for w in wells], {"mode": "neural"})

    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "error", data
    assert "Prior mode" in data["nodes"][1]["error"]["message"]
