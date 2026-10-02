from __future__ import annotations

import pytest

from database.connection import get_db
from tests.workflow_fixtures import workflow_client  # noqa: F401

FEATURE_CURVES = [
    ("GRX", "gamma_ray", "GAPI", lambda gr: gr),
    ("RHOB", "bulk_density", "g/cc", lambda gr: 2.0 + 0.004 * gr),
    ("NPHI", "neutron_porosity", "v/v", lambda gr: 0.40 - 0.001 * gr),
    ("RD", "deep_resistivity", "ohmm", lambda gr: 0.5 + 0.2 * gr),
]
TARGET_CURVE = ("DT", "compressional_dt", "us/ft", lambda gr: 55.0 + 0.25 * gr)
ROW_COUNT = 10


@pytest.fixture
def seeded_with_saved_model(workflow_client):
    """Seed features, run Train, save the model — mirrors the frontend Train panel."""
    from tests.test_workflow_regressor import _seed_regressor_features

    wells = _seed_regressor_features()
    train_well = next(w for w in wells if w["name"] == "A-1")
    spec = {
        "id": "wf-1",
        "name": "Workflow 1",
        "schemaVersion": 1,
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config([train_well["id"]]), "outputConfig": {"target": "parent", "datasetName": "", "suffix": "", "onConflict": "overwrite"}},
            {
                "id": "train",
                "type": "ml_train_regressor",
                "config": {
                    "nodeLabel": "Train Regressor",
                    "targetMeasurement": "DT",
                    "featureMeasurements": "gamma_ray, bulk_density, neutron_porosity, deep_resistivity",
                    "algorithm": "extratrees",
                    "blindWellIds": "",
                    "targetBounds": "",
                    "logFeatures": "",
                    "depthTolerance": 0.01,
                    "randomState": 42,
                },
                "outputConfig": {"target": "parent", "datasetName": "", "suffix": "", "onConflict": "overwrite"},
            },
        ],
        "edges": [
            {"id": "e1", "sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "train", "targetPortId": "scope"},
        ],
    }
    response = workflow_client.post("/workflow/run", json={"spec": spec})
    assert response.status_code == 200
    train_run = response.json()
    assert train_run["status"] == "done", train_run
    model = train_run["nodes"][1]["outputs"]["model"]
    saved = workflow_client.put(
        "/workflow/models/saved-model-1",
        json={"model_id": "saved-model-1", "name": "DT model", "model_json": model, "summary_json": train_run["nodes"][1]["outputs"]["summary"]},
    )
    assert saved.status_code == 200, saved.text
    return wells


def test_frontend_shape_payload_persists_curve(seeded_with_saved_model, workflow_client):
    """Repro: exact frontend payload for a Predict module run (camelCase config,
    normalized outputConfig, node_id module run). Curve must land in the DB."""
    wells = seeded_with_saved_model
    other_well = next(w for w in wells if w["name"] == "B-1")
    spec = {
        "id": "wf-1",
        "name": "Workflow 1",
        "schemaVersion": 1,
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config([other_well["id"]]), "outputConfig": {"target": "parent", "datasetName": "", "suffix": "", "onConflict": "overwrite"}},
            {
                "id": "predict",
                "type": "ml_predict",
                "config": {
                    "nodeLabel": "Predict with Model",
                    "modelSource": "saved",
                    "savedModelId": "saved-model-1",
                    "predictWellIds": "",
                    "featureMeasurements": "",
                    "missingPolicy": "drop",
                    "depthTolerance": 0.01,
                    "curveName": "",
                    "writeEnabled": True,
                },
                "outputConfig": {"target": "parent", "datasetName": "", "suffix": "", "onConflict": "overwrite"},
            },
        ],
        "edges": [
            {"id": "e1", "sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "predict", "targetPortId": "scope"},
        ],
    }
    response = workflow_client.post("/workflow/run", json={"spec": spec, "node_id": "predict"})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "done", data
    predict_node = next(n for n in data["nodes"] if n["node_id"] == "predict")
    result = predict_node["outputs"]["result"]
    assert isinstance(result, dict)
    for key in ("curve_id", "curve_name", "well_id", "dataset_id"):
        assert isinstance(result[key], str), f"{key} missing from persisted output"
    assert result["curve_name"] == "DT_PRED"
    assert predict_node["outputs"]["summary"]["saved_to_database"] is True

    with get_db.locked_connection() as conn:
        rows = conn.execute(
            "SELECT curve_name, curve_type, is_active, point_count, measurement, unit FROM curves WHERE curve_id = ?",
            [result["curve_id"]],
        ).fetchone()
    assert rows is not None, "curve row missing from DB"
    assert rows[1] == "workflow" and rows[2] is True and rows[3] == ROW_COUNT
    # The predicted curve inherits the measurement identity of the training target.
    assert rows[4] == "compressional_dt"
    assert rows[5] == "us/ft"


def test_frontend_shape_payload_write_disabled_skips_db(seeded_with_saved_model, workflow_client):
    """Sanity: the only backend path that skips the write is writeEnabled=False."""
    wells = seeded_with_saved_model
    other_well = next(w for w in wells if w["name"] == "B-1")
    spec = {
        "id": "wf-1",
        "name": "Workflow 1",
        "schemaVersion": 1,
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config([other_well["id"]]), "outputConfig": {"target": "parent", "datasetName": "", "suffix": "", "onConflict": "overwrite"}},
            {
                "id": "predict",
                "type": "ml_predict",
                "config": {"savedModelId": "saved-model-1", "depthTolerance": 0.01, "writeEnabled": False},
                "outputConfig": {"target": "parent", "datasetName": "", "suffix": "", "onConflict": "overwrite"},
            },
        ],
        "edges": [
            {"id": "e1", "sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "predict", "targetPortId": "scope"},
        ],
    }
    response = workflow_client.post("/workflow/run", json={"spec": spec, "node_id": "predict"})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "done", data
    predict_node = next(n for n in data["nodes"] if n["node_id"] == "predict")
    result = predict_node["outputs"]["result"]
    assert "curve_id" not in result, "write-disabled run must not claim a persisted curve"
    assert predict_node["outputs"]["summary"]["saved_to_database"] is False

    with get_db.locked_connection() as conn:
        rows = conn.execute("SELECT COUNT(*) FROM curves WHERE curve_name = 'DT_PRED'").fetchone()
    assert rows[0] == 0


def _scope_config(well_ids: list[str]) -> dict:
    return {
        "requirements": [
            {"axis": "measurement", "value": "gamma_ray", "source": "ml_hint"},
            {"axis": "measurement", "value": "bulk_density", "source": "ml_hint"},
            {"axis": "measurement", "value": "neutron_porosity", "source": "ml_hint"},
            {"axis": "measurement", "value": "deep_resistivity", "source": "ml_hint"},
            {"axis": "mnemonic", "value": "DT", "source": "ml_hint"},
        ],
        "selection": {
            "well_ids": well_ids,
            "dataset_name_filter": ["FINAL"],
            "curve_name_filter": ["GRX", "RHOB", "NPHI", "RD", "DT"],
            "interval": {"mode": "full_dataset", "zonation_dataset_id": None, "zone_ids": []},
        },
    }
