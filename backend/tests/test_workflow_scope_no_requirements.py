from __future__ import annotations

from tests.test_workflow_regressor import _seed_regressor_features
from tests.workflow_fixtures import workflow_client  # noqa: F401


def _selection_only_scope_config(well_ids: list[str]) -> dict:
    return {
        "selection": {
            "well_ids": well_ids,
            "dataset_name_filter": ["FINAL"],
            "curve_name_filter": ["GRX", "RHOB", "NPHI", "RD", "DT"],
            "interval": {"mode": "full_dataset", "zonation_dataset_id": None, "zone_ids": []},
        },
    }


def test_scope_without_requirements_passes_selection(workflow_client):
    """A connected-but-requirement-less Scope (agnostic downstream like QC
    Audit) resolves every selected curve instead of falling back to legacy."""
    wells = _seed_regressor_features()
    spec = {
        "name": "Whole Database Scope",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _selection_only_scope_config([w["id"] for w in wells])},
            {"id": "qc", "type": "ml_qc_audit", "config": {}},
        ],
        "edges": [
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "qc", "targetPortId": "scope"},
        ],
    }

    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "done", data
    scope_outputs = data["nodes"][0]["outputs"]["scope"]
    assert scope_outputs["requirements"] == []
    assert len(scope_outputs["resolved"]) == 2 * 5
    assert {row["curve_name"] for row in scope_outputs["resolved"]} == {"GRX", "RHOB", "NPHI", "RD", "DT"}
    summary = data["nodes"][1]["outputs"]["summary"]
    assert summary["status"] == "ok"
    assert summary["curve_count"] == 2 * 5
    assert summary["well_count"] == 2


def test_scope_without_selection_still_needs_selection(workflow_client):
    """Nothing selected means nothing passes: the QC node reports it plainly."""
    _seed_regressor_features()
    spec = {
        "name": "Empty Scope",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _selection_only_scope_config([])},
            {"id": "qc", "type": "ml_qc_audit", "config": {}},
        ],
        "edges": [
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "qc", "targetPortId": "scope"},
        ],
    }

    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "error", data


def test_scope_resolves_each_curve_once_across_requirements(workflow_client):
    """A DT target plus a DT measurement overlap must not resolve, audit, or
    plot the same DT_PRED-style curve twice."""
    from tests.test_workflow_regressor import _seed_regressor_features

    wells = _seed_regressor_features()
    config = _selection_only_scope_config([w["id"] for w in wells])
    config["requirements"] = [
        {"axis": "mnemonic", "value": "DT", "source": "ml_hint"},
        {"axis": "measurement", "value": "compressional_dt", "source": "ml_hint"},
    ]
    spec = {
        "name": "Overlapping Scope",
        "nodes": [
            {"id": "scope", "type": "scope", "config": config},
            {"id": "qc", "type": "ml_qc_audit", "config": {}},
        ],
        "edges": [
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "qc", "targetPortId": "scope"},
        ],
    }

    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "done", data
    resolved = data["nodes"][0]["outputs"]["scope"]["resolved"]
    curve_ids = [row["curve_id"] for row in resolved]
    assert len(curve_ids) == len(set(curve_ids))
    assert {row["curve_name"] for row in resolved} == {"DT"}
    summary = data["nodes"][1]["outputs"]["summary"]
    assert summary["curve_count"] == 2


def test_scope_passes_only_latest_duplicate_version(workflow_client):
    """Two active same-name versions in one well: scope passes the newest,
    so audits and plots never duplicate it."""
    import uuid

    from database.connection import get_db
    from tests.test_workflow_regressor import _seed_regressor_features

    wells = _seed_regressor_features()
    well_id = next(w["id"] for w in wells if w["name"] == "A-1")
    conn = get_db.get_connection()
    template = conn.execute(
        "SELECT dataset_id, loaded_by, unit FROM curves WHERE well_id = ? AND curve_name = 'DT' LIMIT 1",
        [well_id],
    ).fetchone()
    old_id, new_id = str(uuid.uuid4()), str(uuid.uuid4())
    for curve_id, loaded in ((old_id, "2020-01-01 00:00:00"), (new_id, "2024-01-01 00:00:00")):
        conn.execute(
            "INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_name_original, "
            "curve_type, unit_original, unit, depth_from, depth_to, point_count, measurement, "
            "version_number, date_loaded, loaded_by) "
            "VALUES (?, ?, ?, 'DUP', 'DUP', 'raw', ?, ?, 1000, 1002, 5, 'gamma_ray', 1, ?, ?)",
            [curve_id, template[0], well_id, template[2], template[2], loaded, template[1]],
        )
        for index in range(5):
            depth = 1000.0 + 0.5 * index
            conn.execute(
                "INSERT INTO curve_data VALUES (?, ?, ?, ?, ?, ?, 0)",
                [curve_id, depth, depth, 20.0, 20.0, template[2]],
            )
    config = _selection_only_scope_config([well_id])
    config["selection"]["curve_name_filter"].append("DUP")
    config["requirements"] = [{"axis": "mnemonic", "value": "DUP", "source": "manual_override"}]
    spec = {
        "name": "Duplicate Scope",
        "nodes": [
            {"id": "scope", "type": "scope", "config": config},
            {"id": "qc", "type": "ml_qc_audit", "config": {}},
        ],
        "edges": [
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "qc", "targetPortId": "scope"},
        ],
    }

    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "done", data
    dup_rows = [row for row in data["nodes"][0]["outputs"]["scope"]["resolved"] if row["curve_name"] == "DUP"]
    assert [row["curve_id"] for row in dup_rows] == [new_id]
