from __future__ import annotations

import uuid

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


def test_train_predict_roundtrip_with_blind_well(workflow_client):
    wells = _seed_regressor_features()
    train_well = next(w for w in wells if w["name"] == "A-1")
    blind_well = next(w for w in wells if w["name"] == "B-1")
    spec = {
        "name": "Regressor Workflow",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config([train_well["id"], blind_well["id"]])},
            {
                "id": "train",
                "type": "ml_train_regressor",
                "config": {
                    "targetMeasurement": "DT",
                    "featureMeasurements": "gamma_ray, bulk_density, neutron_porosity, deep_resistivity",
                    "algorithm": "extratrees",
                    "blindWellIds": "B-1",
                    "targetBounds": "40,200",
                    "depthTolerance": 0.01,
                    "randomState": 42,
                },
            },
            {
                "id": "predict",
                "type": "ml_predict",
                "config": {"featureMeasurements": "gamma_ray, bulk_density, neutron_porosity, deep_resistivity", "depthTolerance": 0.01},
            },
        ],
        "edges": [
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "train", "targetPortId": "scope"},
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "predict", "targetPortId": "scope"},
            {"sourceNodeId": "train", "sourcePortId": "model", "targetNodeId": "predict", "targetPortId": "model"},
        ],
    }

    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "done", data
    train_outputs = data["nodes"][1]["outputs"]
    assert train_outputs["summary"]["train_sample_count"] == ROW_COUNT
    assert train_outputs["summary"]["blind_sample_count"] == ROW_COUNT
    assert train_outputs["summary"]["blind_wells"] == ["B-1"]
    assert train_outputs["summary"]["resubstitution"] is False
    assert train_outputs["summary"]["rmse"] < 10.0
    assert isinstance(train_outputs["model"]["estimator"], str)

    predict_outputs = data["nodes"][2]["outputs"]
    assert predict_outputs["summary"]["predicted_curve"] == "DT_PRED"
    assert predict_outputs["summary"]["sample_count"] == 2 * ROW_COUNT

    with get_db.locked_connection() as conn:
        rows = conn.execute(
            "SELECT COUNT(*) FROM curves WHERE curve_name = 'DT_PRED' AND is_active = TRUE"
        ).fetchone()
    assert rows[0] == 2


def test_predict_saved_model_without_wire(workflow_client):
    """Predict can load a saved model directly: no Train node or model edge needed."""
    wells = _seed_regressor_features()
    train_well = next(w for w in wells if w["name"] == "A-1")
    train_spec = {
        "name": "Regressor Workflow",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config([train_well["id"]])},
            {
                "id": "train",
                "type": "ml_train_regressor",
                "config": {
                    "targetMeasurement": "DT",
                    "featureMeasurements": "gamma_ray, bulk_density, neutron_porosity, deep_resistivity",
                    "algorithm": "extratrees",
                },
            },
        ],
        "edges": [
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "train", "targetPortId": "scope"},
        ],
    }
    response = workflow_client.post("/workflow/run", json={"spec": train_spec})
    assert response.status_code == 200
    train_run = response.json()
    assert train_run["status"] == "done", train_run
    model = train_run["nodes"][1]["outputs"]["model"]

    saved = workflow_client.put(
        "/workflow/models/saved-model-1",
        json={"model_id": "saved-model-1", "name": "DT model", "model_json": model},
    )
    assert saved.status_code == 200, saved.text

    other_well = next(w for w in wells if w["name"] == "B-1")
    predict_spec = {
        "name": "Saved Model Prediction",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config([other_well["id"]])},
            {
                "id": "predict",
                "type": "ml_predict",
                "config": {"savedModelId": "saved-model-1", "depthTolerance": 0.01},
            },
        ],
        "edges": [
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "predict", "targetPortId": "scope"},
        ],
    }
    response = workflow_client.post("/workflow/run", json={"spec": predict_spec})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "done", data
    summary = data["nodes"][1]["outputs"]["summary"]
    assert summary["predicted_curve"] == "DT_PRED"
    assert summary["sample_count"] == ROW_COUNT


def test_predict_well_filter_limits_output_wells(workflow_client):
    wells = _seed_regressor_features()
    train_well = next(w for w in wells if w["name"] == "A-1")
    predict_well = next(w for w in wells if w["name"] == "B-1")
    spec = {
        "name": "Regressor Workflow",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config([train_well["id"], predict_well["id"]])},
            {
                "id": "train",
                "type": "ml_train_regressor",
                "config": {
                    "targetMeasurement": "DT",
                    "featureMeasurements": "gamma_ray, bulk_density, neutron_porosity, deep_resistivity",
                    "blindWellIds": "B-1",
                },
            },
            {
                "id": "predict",
                "type": "ml_predict",
                "config": {
                    "featureMeasurements": "gamma_ray, bulk_density, neutron_porosity, deep_resistivity",
                    "depthTolerance": 0.01,
                    "predictWellIds": predict_well["id"],
                },
            },
        ],
        "edges": [
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "train", "targetPortId": "scope"},
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "predict", "targetPortId": "scope"},
            {"sourceNodeId": "train", "sourcePortId": "model", "targetNodeId": "predict", "targetPortId": "model"},
        ],
    }
    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "done", data
    summary = data["nodes"][2]["outputs"]["summary"]
    assert summary["sample_count"] == ROW_COUNT
    assert summary["predicted_wells"] == ["B-1"]

    with get_db.locked_connection() as conn:
        rows = conn.execute(
            "SELECT COUNT(DISTINCT well_id) FROM curves WHERE curve_name = 'DT_PRED' AND is_active = TRUE"
        ).fetchone()
    assert rows[0] == 1


def test_predict_well_filter_rejects_unknown_well(workflow_client):
    wells = _seed_regressor_features()
    spec = {
        "name": "Regressor Workflow",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config([w["id"] for w in wells])},
            {
                "id": "train",
                "type": "ml_train_regressor",
                "config": {
                    "targetMeasurement": "DT",
                    "featureMeasurements": "gamma_ray, bulk_density, neutron_porosity, deep_resistivity",
                },
            },
            {
                "id": "predict",
                "type": "ml_predict",
                "config": {
                    "featureMeasurements": "gamma_ray, bulk_density, neutron_porosity, deep_resistivity",
                    "depthTolerance": 0.01,
                    "predictWellIds": "WELL-404",
                },
            },
        ],
        "edges": [
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "train", "targetPortId": "scope"},
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "predict", "targetPortId": "scope"},
            {"sourceNodeId": "train", "sourcePortId": "model", "targetNodeId": "predict", "targetPortId": "model"},
        ],
    }
    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "error", data
    assert "WELL-404" in data["nodes"][2]["error"]["message"]


def test_predict_via_model_edge_inherits_train_scope(workflow_client):
    """Predict needs no scope edge when its model comes from a Train node:
    the Train node's resolved scope feeds the prediction."""
    wells = _seed_regressor_features()
    train_well = next(w for w in wells if w["name"] == "A-1")
    spec = {
        "name": "Regressor Workflow",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config([train_well["id"]])},
            {
                "id": "train",
                "type": "ml_train_regressor",
                "config": {
                    "targetMeasurement": "DT",
                    "featureMeasurements": "gamma_ray, bulk_density, neutron_porosity, deep_resistivity",
                },
            },
            {
                "id": "predict",
                "type": "ml_predict",
                "config": {
                    "featureMeasurements": "gamma_ray, bulk_density, neutron_porosity, deep_resistivity",
                    "depthTolerance": 0.01,
                },
            },
        ],
        # NOTE: no scope -> predict edge; only scope -> train and train -> predict.
        "edges": [
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "train", "targetPortId": "scope"},
            {"sourceNodeId": "train", "sourcePortId": "model", "targetNodeId": "predict", "targetPortId": "model"},
        ],
    }

    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()

    assert response.status_code == 200
    errors = {n["node_id"]: (n.get("error") or {}).get("message") for n in data["nodes"] if n.get("error")}
    assert data["status"] == "done", f"run failed: {errors}"
    summary = data["nodes"][2]["outputs"]["summary"]
    assert summary["sample_count"] == ROW_COUNT
    assert summary["saved_to_database"] is True

    with get_db.locked_connection() as conn:
        rows = conn.execute(
            "SELECT measurement, unit FROM curves WHERE curve_name = 'DT_PRED' AND is_active = TRUE"
        ).fetchall()
    assert len(rows) == 1
    assert rows[0][0] == "compressional_dt"
    assert rows[0][1] == "us/ft"


def test_predict_without_scope_fails_clearly(workflow_client):
    """A missing scope edge must not surface as a bare KeyError('scope')."""
    wells = _seed_regressor_features()
    train_well = next(w for w in wells if w["name"] == "A-1")
    train_spec = {
        "name": "Regressor Workflow",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config([train_well["id"]])},
            {
                "id": "train",
                "type": "ml_train_regressor",
                "config": {
                    "targetMeasurement": "DT",
                    "featureMeasurements": "gamma_ray, bulk_density, neutron_porosity, deep_resistivity",
                },
            },
        ],
        "edges": [
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "train", "targetPortId": "scope"},
        ],
    }
    response = workflow_client.post("/workflow/run", json={"spec": train_spec})
    assert response.status_code == 200
    model = response.json()["nodes"][1]["outputs"]["model"]

    predict_spec = {
        "name": "Predict without scope",
        "nodes": [
            {
                "id": "predict",
                "type": "ml_predict",
                "config": {"featureMeasurements": "gamma_ray", "depthTolerance": 0.01},
                "output_config": {"target": "parent", "datasetName": "", "suffix": "", "onConflict": "overwrite"},
            },
        ],
        "edges": [],
    }
    workflow_client.put(
        "/workflow/models/saved-model-1",
        json={"model_id": "saved-model-1", "name": "DT model", "model_json": model},
    )
    predict_spec["nodes"][0]["config"]["savedModelId"] = "saved-model-1"
    response = workflow_client.post("/workflow/run", json={"spec": predict_spec})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "error", data
    message = data["nodes"][0]["error"]["message"]
    assert "Scope" in message
    assert "scope input" in message

    with get_db.locked_connection() as conn:
        rows = conn.execute("SELECT COUNT(*) FROM curves WHERE curve_name = 'DT_PRED'").fetchone()
    assert rows[0] == 0


def test_predict_without_model_or_saved_model_fails_clearly(workflow_client):
    wells = _seed_regressor_features()
    spec = {
        "name": "Regressor Workflow",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config([w["id"] for w in wells])},
            {
                "id": "predict",
                "type": "ml_predict",
                "config": {
                    "featureMeasurements": "gamma_ray, bulk_density, neutron_porosity, deep_resistivity",
                    "depthTolerance": 0.01,
                },
            },
        ],
        "edges": [
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "predict", "targetPortId": "scope"},
        ],
    }
    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "error", data
    assert "No model available" in data["nodes"][1]["error"]["message"]


def test_train_rejects_unknown_blind_well(workflow_client):
    wells = _seed_regressor_features()
    spec = {
        "name": "Regressor Workflow",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config([w["id"] for w in wells])},
            {
                "id": "train",
                "type": "ml_train_regressor",
                "config": {
                    "targetMeasurement": "DT",
                    "featureMeasurements": "gamma_ray, bulk_density, neutron_porosity, deep_resistivity",
                    "blindWellIds": "NOPE",
                },
            },
        ],
        "edges": [
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "train", "targetPortId": "scope"},
        ],
    }

    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "error", data
    assert "NOPE" in data["nodes"][1]["error"]["message"]


def test_train_requires_target_in_scope(workflow_client):
    wells = _seed_regressor_features()
    config = _scope_config([w["id"] for w in wells])
    config["requirements"] = [item for item in config["requirements"] if item["value"] != "DT"]
    config["selection"]["curve_name_filter"] = ["GRX", "RHOB", "NPHI", "RD"]
    spec = {
        "name": "Regressor Workflow",
        "nodes": [
            {"id": "scope", "type": "scope", "config": config},
            {
                "id": "train",
                "type": "ml_train_regressor",
                "config": {"targetMeasurement": "DT", "featureMeasurements": "gamma_ray, bulk_density, neutron_porosity, deep_resistivity"},
            },
        ],
        "edges": [
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "train", "targetPortId": "scope"},
        ],
    }

    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "error", data
    assert "DT" in data["nodes"][1]["error"]["message"]
    assert "Scope currently resolves" in data["nodes"][1]["error"]["message"]
    assert "GRX" in data["nodes"][1]["error"]["message"]


def test_train_requires_explicit_features(workflow_client):
    """Empty feature selection fails cleanly instead of assuming defaults."""
    wells = _seed_regressor_features()
    spec = {
        "name": "Regressor Workflow",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config([w["id"] for w in wells])},
            {
                "id": "train",
                "type": "ml_train_regressor",
                "config": {"targetMeasurement": "DT", "featureMeasurements": ""},
            },
        ],
        "edges": [
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "train", "targetPortId": "scope"},
        ],
    }

    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "error", data
    assert "No features selected" in data["nodes"][1]["error"]["message"]


def test_train_requires_explicit_target(workflow_client):
    """No assumed target: empty targetMeasurement fails cleanly."""
    wells = _seed_regressor_features()
    spec = {
        "name": "Regressor Workflow",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config([w["id"] for w in wells])},
            {
                "id": "train",
                "type": "ml_train_regressor",
                "config": {
                    "targetMeasurement": "",
                    "featureMeasurements": "gamma_ray, bulk_density, neutron_porosity, deep_resistivity",
                },
            },
        ],
        "edges": [
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "train", "targetPortId": "scope"},
        ],
    }

    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "error", data
    assert "No target selected" in data["nodes"][1]["error"]["message"]


def test_train_skips_features_missing_from_scope(workflow_client):
    """Scope is the source of truth: unresolvable features are skipped and reported."""
    wells = _seed_regressor_features()
    spec = {
        "name": "Regressor Workflow",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config([w["id"] for w in wells])},
            {
                "id": "train",
                "type": "ml_train_regressor",
                "config": {
                    "targetMeasurement": "DT",
                    "featureMeasurements": "gamma_ray, bulk_density, neutron_porosity, deep_resistivity, caliper",
                },
            },
        ],
        "edges": [
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "train", "targetPortId": "scope"},
        ],
    }

    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "done", data
    summary = data["nodes"][1]["outputs"]["summary"]
    assert summary["feature_names"] == ["gamma_ray", "bulk_density", "neutron_porosity", "deep_resistivity"]
    assert summary["dropped_features"] == ["caliper"]


def test_train_rejects_features_all_missing_from_scope(workflow_client):
    wells = _seed_regressor_features()
    spec = {
        "name": "Regressor Workflow",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config([w["id"] for w in wells])},
            {
                "id": "train",
                "type": "ml_train_regressor",
                "config": {"targetMeasurement": "DT", "featureMeasurements": "caliper"},
            },
        ],
        "edges": [
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "train", "targetPortId": "scope"},
        ],
    }

    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "error", data
    assert "None of [caliper] resolve" in data["nodes"][1]["error"]["message"]


def test_train_ignores_unrelated_scope_curves(workflow_client):
    """The Train node consumes only its features+target from shared scope input."""
    wells = _seed_regressor_features()
    _seed_sp_curve()
    config = _scope_config([w["id"] for w in wells])
    config["requirements"].append({"axis": "mnemonic", "value": "SP", "source": "ml_hint"})
    config["selection"]["curve_name_filter"].append("SP")
    spec = {
        "name": "Regressor Workflow",
        "nodes": [
            {"id": "scope", "type": "scope", "config": config},
            {
                "id": "train",
                "type": "ml_train_regressor",
                "config": {
                    "targetMeasurement": "DT",
                    "featureMeasurements": "gamma_ray, bulk_density, neutron_porosity, deep_resistivity",
                    "blindWellIds": "B-1",
                },
            },
        ],
        "edges": [
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "train", "targetPortId": "scope"},
        ],
    }

    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "done", data
    summary = data["nodes"][1]["outputs"]["summary"]
    assert summary["feature_names"] == ["gamma_ray", "bulk_density", "neutron_porosity", "deep_resistivity"]
    assert summary["target"] == "DT"
    assert summary["train_sample_count"] == ROW_COUNT
    assert summary["blind_sample_count"] == ROW_COUNT


def test_train_names_missing_features_split_across_datasets(workflow_client):
    """Features spread over two datasets per well must name the gaps, not fail bare."""
    wells = _seed_regressor_features()
    split_well = _split_features_into_second_dataset()
    config = _scope_config([split_well])
    config["selection"]["dataset_name_filter"] = ["FINAL", "RAW2"]
    spec = {
        "name": "Regressor Workflow",
        "nodes": [
            {"id": "scope", "type": "scope", "config": config},
            {
                "id": "train",
                "type": "ml_train_regressor",
                "config": {"targetMeasurement": "DT", "featureMeasurements": "gamma_ray, bulk_density, neutron_porosity, deep_resistivity"},
            },
        ],
        "edges": [
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "train", "targetPortId": "scope"},
        ],
    }

    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "error", data
    message = data["nodes"][1]["error"]["message"]
    assert "bulk_density" in message
    assert "gamma_ray" in message
    assert "one dataset" in message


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


def _seed_sp_curve() -> None:
    with get_db.locked_connection() as conn:
        row = conn.execute("SELECT well_id, dataset_id, loaded_by FROM curves WHERE curve_name = 'GAMMA' LIMIT 1").fetchone()
        curve_id = str(uuid.uuid4())
        conn.execute(
            "INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_name_original, "
            "curve_type, unit_original, unit, depth_from, depth_to, point_count, loaded_by) "
            "VALUES (?, ?, ?, 'SP', 'SP', 'raw', 'mV', 'mV', 1000, 1001, 3, ?)",
            [curve_id, row[1], row[0], row[2]],
        )
        for idx, value in enumerate([-50.0, -20.0, 0.0]):
            depth = 1000.0 + (idx * 0.5)
            conn.execute("INSERT INTO curve_data VALUES (?, ?, ?, ?, ?, 'mV', 0)", [curve_id, depth, depth, value, value])


def _seed_regressor_features() -> list[dict]:
    with get_db.locked_connection() as conn:
        wells = [
            {"id": row[0], "name": row[1]}
            for row in conn.execute("SELECT well_id, well_name FROM wells WHERE is_active = TRUE").fetchall()
        ]
        for well in wells:
            offset = 0.0 if well["name"] == "A-1" else 5.0
            dataset_id = conn.execute(
                "SELECT dataset_id FROM datasets WHERE well_id = ? AND dataset_name = 'FINAL'",
                [well["id"]],
            ).fetchone()[0]
            loaded_by = conn.execute("SELECT loaded_by FROM datasets WHERE dataset_id = ?", [dataset_id]).fetchone()[0]
            for name, measurement, unit, fn in FEATURE_CURVES + [TARGET_CURVE]:
                curve_id = str(uuid.uuid4())
                conn.execute(
                    "INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_name_original, "
                    "curve_type, unit_original, unit, depth_from, depth_to, point_count, measurement, loaded_by) "
                    "VALUES (?, ?, ?, ?, ?, 'raw', ?, ?, 1000, 1004.5, ?, ?, ?)",
                    [curve_id, dataset_id, well["id"], name, name, unit, unit, ROW_COUNT, measurement, loaded_by],
                )
                for idx in range(ROW_COUNT):
                    gr = 20.0 + 10.0 * idx + offset
                    depth = 1000.0 + 0.5 * idx
                    value = float(fn(gr))
                    conn.execute(
                        "INSERT INTO curve_data VALUES (?, ?, ?, ?, ?, ?, 0)",
                        [curve_id, depth, depth, value, value, unit],
                    )
    return wells


def _split_features_into_second_dataset() -> str:
    """Seed well C-1 with features split across datasets: GRX+DT in FINAL, rest in RAW2."""
    with get_db.locked_connection() as conn:
        template = conn.execute(
            "SELECT project_id, loaded_by FROM wells WHERE well_name = 'A-1' LIMIT 1"
        ).fetchone()
        well_id = str(uuid.uuid4())
        conn.execute(
            "INSERT INTO wells (well_id, project_id, well_name, loaded_by) VALUES (?, ?, 'C-1', ?)",
            [well_id, template[0], template[1]],
        )
        layout = [
            ("FINAL", [("GRX", "gamma_ray", "GAPI", 60.0), ("DT", "compressional_dt", "us/ft", 75.0)]),
            ("RAW2", [("RHOB", "bulk_density", "g/cc", 2.3), ("NPHI", "neutron_porosity", "v/v", 0.25), ("RD", "deep_resistivity", "ohmm", 10.0)]),
        ]
        for dataset_name, curves in layout:
            dataset_id = str(uuid.uuid4())
            conn.execute(
                "INSERT INTO datasets (dataset_id, well_id, dataset_name, dataset_type, depth_from, depth_to, depth_type, loaded_by) "
                "VALUES (?, ?, ?, 'log', 1000, 1004.5, 'MD', ?)",
                [dataset_id, well_id, dataset_name, template[1]],
            )
            for name, measurement, unit, value in curves:
                curve_id = str(uuid.uuid4())
                conn.execute(
                    "INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_name_original, "
                    "curve_type, unit_original, unit, depth_from, depth_to, point_count, measurement, loaded_by) "
                    "VALUES (?, ?, ?, ?, ?, 'raw', ?, ?, 1000, 1004.5, 10, ?, ?)",
                    [curve_id, dataset_id, well_id, name, name, unit, unit, measurement, template[1]],
                )
                for idx in range(10):
                    depth = 1000.0 + 0.5 * idx
                    conn.execute(
                        "INSERT INTO curve_data VALUES (?, ?, ?, ?, ?, ?, 0)",
                        [curve_id, depth, depth, value, value, unit],
                    )
        return well_id
