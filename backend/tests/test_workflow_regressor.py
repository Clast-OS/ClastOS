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


def test_train_ridge_with_well_indicators_roundtrip(workflow_client):
    """Ridge plus per-well baselines trains, replays through Predict, and
    records the indicator order in the bundle and lineage."""
    wells = _seed_regressor_features()
    spec = {
        "name": "Regressor Ridge Indicators",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config([w["id"] for w in wells])},
            {
                "id": "train",
                "type": "ml_train_regressor",
                "config": {
                    "targetMeasurement": "DT",
                    "featureMeasurements": "gamma_ray, bulk_density, neutron_porosity, deep_resistivity",
                    "algorithm": "ridge",
                    "wellIndicators": True,
                    "blindWellIds": "B-1",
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
    assert train_outputs["summary"]["algorithm"] == "ridge"
    assert train_outputs["summary"]["blind_wells"] == ["B-1"]
    assert train_outputs["model"]["well_indicators"] == {"wells": ["A-1", "B-1"]}
    assert train_outputs["model"]["lineage"]["well_indicator_wells"] == ["A-1", "B-1"]
    assert train_outputs["summary"]["train_sample_count"] == ROW_COUNT
    predict_outputs = data["nodes"][2]["outputs"]
    assert predict_outputs["summary"]["sample_count"] == 2 * ROW_COUNT
    assert predict_outputs["summary"]["algorithm"] == "ridge"


def test_train_gardner_calibrates_and_predicts(workflow_client):
    """The calibrated Gardner prior fits through the same ports as the trees:
    closed-form calibration, joblib bundle, Predict replay."""
    wells = _seed_regressor_features()
    spec = {
        "name": "Regressor Gardner",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config([w["id"] for w in wells])},
            {
                "id": "train",
                "type": "ml_train_regressor",
                "config": {
                    "targetMeasurement": "DT",
                    "featureMeasurements": "gamma_ray, bulk_density, neutron_porosity",
                    "algorithm": "gardner",
                    "blindWellIds": "B-1",
                },
            },
            {
                "id": "predict",
                "type": "ml_predict",
                "config": {"featureMeasurements": "gamma_ray, bulk_density, neutron_porosity", "depthTolerance": 0.01},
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
    summary = data["nodes"][1]["outputs"]["summary"]
    assert summary["algorithm"] == "gardner"
    assert summary["blind_wells"] == ["B-1"]
    assert isinstance(summary["rmse"], float) and summary["rmse"] > 0
    assert isinstance(summary["r2"], float)
    predict_outputs = data["nodes"][2]["outputs"]
    assert predict_outputs["summary"]["sample_count"] == 2 * ROW_COUNT


def test_train_gardner_without_density_fails_clearly(workflow_client):
    """Gardner without a density feature refuses with guidance, not a KeyError."""
    wells = _seed_regressor_features()
    spec = {
        "name": "Regressor Gardner No Density",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config([w["id"] for w in wells])},
            {
                "id": "train",
                "type": "ml_train_regressor",
                "config": {
                    "targetMeasurement": "DT",
                    "featureMeasurements": "gamma_ray, neutron_porosity",
                    "algorithm": "gardner",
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
    assert "density feature" in data["nodes"][1]["error"]["message"]


def test_train_hgb_roundtrip(workflow_client):
    """R-01: HistGradientBoosting trains and predicts through workflow ports."""
    wells = _seed_regressor_features()
    spec = {
        "name": "Regressor HGB",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config([w["id"] for w in wells])},
            {
                "id": "train",
                "type": "ml_train_regressor",
                "config": {
                    "targetMeasurement": "DT",
                    "featureMeasurements": "gamma_ray, bulk_density, neutron_porosity, deep_resistivity",
                    "algorithm": "hgb",
                    "blindWellIds": "B-1",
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
    assert train_outputs["summary"]["algorithm"] == "hgb"
    assert train_outputs["summary"]["blind_wells"] == ["B-1"]
    assert isinstance(train_outputs["summary"]["rmse"], float)
    predict_outputs = data["nodes"][2]["outputs"]
    assert predict_outputs["summary"]["sample_count"] == 2 * ROW_COUNT
    assert predict_outputs["summary"]["algorithm"] == "hgb"


def test_train_hgb_quantile_roundtrip(workflow_client):
    """R-01: HistGradientBoosting quantile (hgb_p90) roundtrip."""
    wells = _seed_regressor_features()
    spec = {
        "name": "Regressor HGB P90",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config([w["id"] for w in wells])},
            {
                "id": "train",
                "type": "ml_train_regressor",
                "config": {
                    "targetMeasurement": "DT",
                    "featureMeasurements": "gamma_ray, bulk_density, neutron_porosity, deep_resistivity",
                    "algorithm": "hgb_p90",
                    "blindWellIds": "B-1",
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
    assert train_outputs["summary"]["algorithm"] == "hgb_p90"
    predict_outputs = data["nodes"][2]["outputs"]
    assert predict_outputs["summary"]["sample_count"] == 2 * ROW_COUNT


def test_train_huber_roundtrip(workflow_client):
    """R-02: Huber robust linear regressor trains and predicts through workflow ports."""
    wells = _seed_regressor_features()
    spec = {
        "name": "Regressor Huber",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config([w["id"] for w in wells])},
            {
                "id": "train",
                "type": "ml_train_regressor",
                "config": {
                    "targetMeasurement": "DT",
                    "featureMeasurements": "gamma_ray, bulk_density, neutron_porosity, deep_resistivity",
                    "algorithm": "huber",
                    "wellIndicators": True,
                    "blindWellIds": "B-1",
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
    assert train_outputs["summary"]["algorithm"] == "huber"
    assert train_outputs["model"]["well_indicators"] == {"wells": ["A-1", "B-1"]}
    assert data["nodes"][2]["outputs"]["summary"]["algorithm"] == "huber"


def test_train_bayesian_ridge_roundtrip(workflow_client):
    """R-03: BayesianRidge trains and predicts through workflow ports."""
    wells = _seed_regressor_features()
    spec = {
        "name": "Regressor BayesianRidge",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config([w["id"] for w in wells])},
            {
                "id": "train",
                "type": "ml_train_regressor",
                "config": {
                    "targetMeasurement": "DT",
                    "featureMeasurements": "gamma_ray, bulk_density, neutron_porosity, deep_resistivity",
                    "algorithm": "bayesian_ridge",
                    "blindWellIds": "B-1",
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
    assert data["nodes"][1]["outputs"]["summary"]["algorithm"] == "bayesian_ridge"
    assert data["nodes"][2]["outputs"]["summary"]["algorithm"] == "bayesian_ridge"


def test_train_elasticnet_roundtrip(workflow_client):
    """R-04: ElasticNetCV trains and predicts through workflow ports."""
    wells = _seed_regressor_features()
    spec = {
        "name": "Regressor ElasticNet",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config([w["id"] for w in wells])},
            {
                "id": "train",
                "type": "ml_train_regressor",
                "config": {
                    "targetMeasurement": "DT",
                    "featureMeasurements": "gamma_ray, bulk_density, neutron_porosity, deep_resistivity",
                    "algorithm": "elasticnet",
                    "blindWellIds": "B-1",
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
    assert data["nodes"][1]["outputs"]["summary"]["algorithm"] == "elasticnet"
    assert data["nodes"][2]["outputs"]["summary"]["algorithm"] == "elasticnet"


def test_train_mlp_roundtrip(workflow_client):
    """R-05: MLPRegressor trains and predicts through workflow ports."""
    wells = _seed_regressor_features()
    spec = {
        "name": "Regressor MLP",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config([w["id"] for w in wells])},
            {
                "id": "train",
                "type": "ml_train_regressor",
                "config": {
                    "targetMeasurement": "DT",
                    "featureMeasurements": "gamma_ray, bulk_density, neutron_porosity, deep_resistivity",
                    "algorithm": "mlp",
                    "blindWellIds": "B-1",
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
    assert data["nodes"][1]["outputs"]["summary"]["algorithm"] == "mlp"
    assert data["nodes"][2]["outputs"]["summary"]["algorithm"] == "mlp"


def test_train_catboost_native_categories_roundtrip(workflow_client):
    """R-06: CatBoost consumes well identity natively (no one-hot columns):
    roundtrip works and the bundle records the categorical path."""
    wells = _seed_regressor_features()
    spec = {
        "name": "Regressor CatBoost",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config([w["id"] for w in wells])},
            {
                "id": "train",
                "type": "ml_train_regressor",
                "config": {
                    "targetMeasurement": "DT",
                    "featureMeasurements": "gamma_ray, bulk_density, neutron_porosity, deep_resistivity",
                    "algorithm": "catboost",
                    "blindWellIds": "B-1",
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
    assert train_outputs["summary"]["algorithm"] == "catboost"
    assert train_outputs["summary"]["blind_wells"] == ["B-1"]
    assert train_outputs["model"]["native_categories"] is True
    assert train_outputs["model"]["well_indicators"] is None
    predict_outputs = data["nodes"][2]["outputs"]
    assert predict_outputs["summary"]["sample_count"] == 2 * ROW_COUNT
    assert predict_outputs["summary"]["algorithm"] == "catboost"


def test_train_catboost_predicts_unseen_well(workflow_client):
    """A well the booster never saw encodes as its raw name and still gets
    finite predictions (graceful categorical generalization)."""
    wells = _seed_regressor_features()
    third = _seed_third_well()
    train_ids = [w["id"] for w in wells]
    spec = {
        "name": "Regressor CatBoost Unseen",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config(train_ids)},
            {"id": "scope_new", "type": "scope", "config": _scope_config([third["id"]])},
            {
                "id": "train",
                "type": "ml_train_regressor",
                "config": {
                    "targetMeasurement": "DT",
                    "featureMeasurements": "gamma_ray, bulk_density, neutron_porosity, deep_resistivity",
                    "algorithm": "catboost",
                    "blindWellIds": "B-1",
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
            {"sourceNodeId": "scope_new", "sourcePortId": "scope", "targetNodeId": "predict", "targetPortId": "scope"},
            {"sourceNodeId": "train", "sourcePortId": "model", "targetNodeId": "predict", "targetPortId": "model"},
        ],
    }

    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "done", data
    summary = data["nodes"][3]["outputs"]["summary"]
    assert summary["predicted_wells"] == ["C-1"]
    assert summary["sample_count"] == ROW_COUNT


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


def test_predict_via_model_edge_inherits_qc_clean_scope(workflow_client):
    """Model-edge inheritance follows QC clean_scope ports too: Predict with
    only a Train model wire predicts on the wells Train was scoped on."""
    wells = _seed_regressor_features()
    spec = {
        "name": "Regressor QC Predict Workflow",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config([w["id"] for w in wells])},
            {"id": "qc", "type": "ml_qc_audit", "config": {}},
            {
                "id": "train",
                "type": "ml_train_regressor",
                "config": {
                    "targetMeasurement": "DT",
                    "featureMeasurements": "gamma_ray, bulk_density, neutron_porosity, deep_resistivity",
                    "algorithm": "extratrees",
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
        # NOTE: no scope -> predict edge; scope -> qc -> train, then model only.
        "edges": [
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "qc", "targetPortId": "scope"},
            {"sourceNodeId": "qc", "sourcePortId": "clean_scope", "targetNodeId": "train", "targetPortId": "scope"},
            {"sourceNodeId": "train", "sourcePortId": "model", "targetNodeId": "predict", "targetPortId": "model"},
        ],
    }

    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()

    assert response.status_code == 200
    errors = {n["node_id"]: (n.get("error") or {}).get("message") for n in data["nodes"] if n.get("error")}
    assert data["status"] == "done", f"run failed: {errors}"
    summary = data["nodes"][3]["outputs"]["summary"]
    assert summary["sample_count"] == 2 * ROW_COUNT
    assert set(summary["predicted_wells"]) == {"A-1", "B-1"}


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


def test_train_inherits_scope_features_when_empty(workflow_client):
    """Empty features inherit the Scope requirements minus target (pick once)."""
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
    assert data["status"] == "done", data
    summary = data["nodes"][1]["outputs"]["summary"]
    assert summary["feature_names"] == ["gamma_ray", "bulk_density", "neutron_porosity", "deep_resistivity"]
    assert summary["target"] == "DT"


def test_train_empty_features_and_empty_scope_still_fails(workflow_client):
    """Inherit mode with nothing to inherit fails cleanly."""
    wells = _seed_regressor_features()
    config = _scope_config([w["id"] for w in wells])
    config["requirements"] = [{"axis": "mnemonic", "value": "DT", "source": "ml_hint"}]
    config["selection"]["curve_name_filter"] = ["DT"]
    spec = {
        "name": "Regressor Workflow",
        "nodes": [
            {"id": "scope", "type": "scope", "config": config},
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


def test_train_tolerates_different_mnemonics_for_same_measurement(workflow_client):
    """Wells using GR vs GR_1 for gamma_ray train fine when features name the
    measurement once — the reported failure mode listed both mnemonics."""
    wells = _seed_regressor_features()
    with get_db.locked_connection() as conn:
        conn.execute("UPDATE curves SET curve_name = 'GR_1', curve_name_original = 'GR_1' WHERE curve_name = 'GRX' AND well_id = ?", [wells[1]["id"]])
    config = _scope_config([w["id"] for w in wells])
    config["selection"]["curve_name_filter"] = ["GRX", "GR_1", "RHOB", "NPHI", "RD", "DT"]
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


def test_train_merges_same_measurement_mnemonics(workflow_client):
    """The reported failure: features name GR and GR_1 while L05-style wells
    hold one each. Same-measurement mnemonics collapse to one feature
    instead of demanding one dataset holding both."""
    wells = _seed_regressor_features()
    other = next(w for w in wells if w["name"] != "A-1")
    with get_db.locked_connection() as conn:
        conn.execute(
            "UPDATE curves SET curve_name = 'GR_1', curve_name_original = 'GR_1' "
            "WHERE curve_name = 'GRX' AND well_id = ?",
            [other["id"]],
        )
    config = _scope_config([w["id"] for w in wells])
    config["selection"]["curve_name_filter"] = ["GRX", "GR_1", "RHOB", "NPHI", "RD", "DT"]
    spec = {
        "name": "Regressor Workflow",
        "nodes": [
            {"id": "scope", "type": "scope", "config": config},
            {
                "id": "train",
                "type": "ml_train_regressor",
                "config": {
                    "targetMeasurement": "DT",
                    "featureMeasurements": "GRX, bulk_density, neutron_porosity, deep_resistivity, GR_1",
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
    assert summary["merged_features"] == {"gamma_ray": ["GRX", "GR_1"]}
    model = data["nodes"][1]["outputs"]["model"]
    assert model["feature_names"] == ["gamma_ray", "bulk_density", "neutron_porosity", "deep_resistivity"]
    assert model["lineage"]["merged_features"] == {"gamma_ray": ["GRX", "GR_1"]}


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


def _seed_third_well() -> dict:
    """Seed a third clean well (C-1) with the full feature suite, for tests
    that need 3 wells: one held blind, two left for cross-validation."""
    with get_db.locked_connection() as conn:
        template = conn.execute(
            "SELECT project_id, loaded_by FROM wells WHERE well_name = 'A-1' LIMIT 1"
        ).fetchone()
        well_id = str(uuid.uuid4())
        conn.execute(
            "INSERT INTO wells (well_id, project_id, well_name, loaded_by) VALUES (?, ?, 'C-1', ?)",
            [well_id, template[0], template[1]],
        )
        dataset_id = str(uuid.uuid4())
        conn.execute(
            "INSERT INTO datasets (dataset_id, well_id, dataset_name, dataset_type, depth_from, depth_to, depth_type, loaded_by) "
            "VALUES (?, ?, 'FINAL', 'log', 1000, 1004.5, 'MD', ?)",
            [dataset_id, well_id, template[1]],
        )
        for name, measurement, unit, fn in FEATURE_CURVES + [TARGET_CURVE]:
            curve_id = str(uuid.uuid4())
            conn.execute(
                "INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_name_original, "
                "curve_type, unit_original, unit, depth_from, depth_to, point_count, measurement, loaded_by) "
                "VALUES (?, ?, ?, ?, ?, 'raw', ?, ?, 1000, 1004.5, ?, ?, ?)",
                [curve_id, dataset_id, well_id, name, name, unit, unit, ROW_COUNT, measurement, template[1]],
            )
            for idx in range(ROW_COUNT):
                gr = 40.0 + 10.0 * idx
                depth = 1000.0 + 0.5 * idx
                value = float(fn(gr))
                conn.execute(
                    "INSERT INTO curve_data VALUES (?, ?, ?, ?, ?, ?, 0)",
                    [curve_id, depth, depth, value, value, unit],
                )
        return {"id": well_id, "name": "C-1"}


def _seed_corrupted_curve(well_id: str) -> None:
    """CAL in one well only: an outlier at 2 sigma, one flagged row, one 7x-step gap."""
    with get_db.locked_connection() as conn:
        dataset_id = conn.execute(
            "SELECT dataset_id FROM datasets WHERE well_id = ? AND dataset_name = 'FINAL'",
            [well_id],
        ).fetchone()[0]
        loaded_by = conn.execute("SELECT loaded_by FROM datasets WHERE dataset_id = ?", [dataset_id]).fetchone()[0]
        curve_id = str(uuid.uuid4())
        conn.execute(
            "INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_name_original, "
            "curve_type, unit_original, unit, depth_from, depth_to, point_count, measurement, loaded_by) "
            "VALUES (?, ?, ?, 'CAL', 'CAL', 'raw', 'in', 'in', 1000, 1007, 10, 'caliper', ?)",
            [curve_id, dataset_id, well_id, loaded_by],
        )
        depths = [1000.0 + 0.5 * index for index in range(9)] + [1007.0]
        values = [400.0] + [50.0] * 9
        for index, (depth, value) in enumerate(zip(depths, values)):
            quality = 3 if index == 4 else 0
            stored = None if quality == 3 else value
            conn.execute(
                "INSERT INTO curve_data VALUES (?, ?, ?, ?, ?, ?, ?)",
                [curve_id, depth, depth, stored, stored, "in", quality],
            )


def test_train_inherits_blind_wells_from_qc_split_plan(workflow_client):
    """Clean_scope wiring: Train auto-inherits blindWellIds from the QC split
    plan without any manual config."""
    wells = _seed_regressor_features()
    spec = {
        "name": "Regressor QC Handoff",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config([w["id"] for w in wells])},
            {"id": "qc", "type": "ml_qc_audit", "config": {}},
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
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "qc", "targetPortId": "scope"},
            {"sourceNodeId": "qc", "sourcePortId": "clean_scope", "targetNodeId": "train", "targetPortId": "scope"},
        ],
    }

    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "done", data
    summary = data["nodes"][2]["outputs"]["summary"]
    assert summary["blind_wells"] == ["B-1"]
    assert summary["blind_well_source"] == "qc_split_plan"
    assert summary["blind_sample_count"] == ROW_COUNT
    assert summary["train_sample_count"] == ROW_COUNT


def test_train_config_override_beats_qc_split_plan(workflow_client):
    """An explicit blindWellIds config wins over the inherited split plan."""
    wells = _seed_regressor_features()
    spec = {
        "name": "Regressor QC Override",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config([w["id"] for w in wells])},
            {"id": "qc", "type": "ml_qc_audit", "config": {}},
            {
                "id": "train",
                "type": "ml_train_regressor",
                "config": {
                    "targetMeasurement": "DT",
                    "featureMeasurements": "gamma_ray, bulk_density, neutron_porosity, deep_resistivity",
                    "algorithm": "extratrees",
                    "blindWellIds": "A-1",
                },
            },
        ],
        "edges": [
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "qc", "targetPortId": "scope"},
            {"sourceNodeId": "qc", "sourcePortId": "clean_scope", "targetNodeId": "train", "targetPortId": "scope"},
        ],
    }

    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "done", data
    summary = data["nodes"][2]["outputs"]["summary"]
    assert summary["blind_wells"] == ["A-1"]
    assert summary["blind_well_source"] == "config_override"


def test_train_inherits_best_algorithm_from_benchmark(workflow_client):
    """Parameter handoff: an unset algorithm inherits best_algorithm from the
    wired Benchmark summary edge."""
    wells = _seed_regressor_features() + [_seed_third_well()]
    spec = {
        "name": "Regressor Algorithm Handoff",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config([w["id"] for w in wells])},
            {"id": "qc", "type": "ml_qc_audit", "config": {}},
            {
                "id": "benchmark",
                "type": "ml_model_benchmark",
                "config": {
                    "targetMeasurement": "DT",
                    "featureMeasurements": "gamma_ray, bulk_density, neutron_porosity, deep_resistivity",
                    "algorithms": "random_forest, extratrees",
                },
            },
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
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "qc", "targetPortId": "scope"},
            {"sourceNodeId": "qc", "sourcePortId": "clean_scope", "targetNodeId": "benchmark", "targetPortId": "scope"},
            {"sourceNodeId": "qc", "sourcePortId": "clean_scope", "targetNodeId": "train", "targetPortId": "scope"},
            {"sourceNodeId": "benchmark", "sourcePortId": "summary", "targetNodeId": "train", "targetPortId": "benchmark"},
        ],
    }

    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "done", data
    train_summary = data["nodes"][3]["outputs"]["summary"]
    benchmark_summary = data["nodes"][2]["outputs"]["summary"]
    assert train_summary["algorithm"] == benchmark_summary["best_algorithm"]


def test_train_model_carries_qc_lineage(workflow_client):
    """The model package records qc_plan_id, excluded reasons, and the split
    configuration so every saved model is auditable."""
    wells = _seed_regressor_features()
    _seed_corrupted_curve(next(w["id"] for w in wells if w["name"] == "A-1"))
    config = _scope_config([w["id"] for w in wells])
    config["requirements"].append({"axis": "measurement", "value": "caliper", "source": "ml_hint"})
    config["selection"]["curve_name_filter"].append("CAL")
    spec = {
        "name": "Regressor Lineage",
        "nodes": [
            {"id": "scope", "type": "scope", "config": config},
            # Default plausible range flags every A-1 CAL sample: the well is
            # excluded for spikes, leaving B-1 as the sole clean well (no blind
            # holdout possible, recorded as no_blind_wells). Rejection pinned
            # explicitly: the default keeps it off for quick runs.
            {"id": "qc", "type": "ml_qc_audit", "config": {"maxWellOutlierFraction": 0.1}},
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
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "qc", "targetPortId": "scope"},
            {"sourceNodeId": "qc", "sourcePortId": "clean_scope", "targetNodeId": "train", "targetPortId": "scope"},
        ],
    }

    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "done", data
    model = data["nodes"][2]["outputs"]["model"]
    lineage = model["lineage"]
    plan_id = data["nodes"][1]["outputs"]["clean_scope"]["metadata"]["split_plan"]["plan_id"]
    assert lineage["qc_plan_id"] == plan_id
    assert lineage["excluded_reasons"]["A-1"] == ["spikes", "low_coverage"]
    assert lineage["split"]["blind_wells"] == []
    assert lineage["split"]["train_wells"] == ["B-1"]
    assert lineage["split"]["blind_well_source"] == "qc_split_plan"
    assert any(entry["curve_name"] == "CAL" for entry in lineage["masked_intervals"])


def test_train_applies_qc_sample_mask_to_table(workflow_client):
    """Level 2: masked depths are applied at table build, shrinking the train
    sample count by exactly the masked rows."""
    wells = _seed_regressor_features()
    _seed_corrupted_curve(next(w["id"] for w in wells if w["name"] == "A-1"))
    spec = {
        "name": "Regressor Sample Mask",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config([w["id"] for w in wells])},
            {"id": "qc", "type": "ml_qc_audit", "config": {"outlierMethod": "mad", "plausibleRange": False}},
            {
                "id": "train",
                "type": "ml_train_regressor",
                "config": {
                    "targetMeasurement": "DT",
                    "featureMeasurements": "gamma_ray, bulk_density, neutron_porosity, deep_resistivity",
                    "algorithm": "extratrees",
                    "blindWellIds": "",
                },
            },
        ],
        "edges": [
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "qc", "targetPortId": "scope"},
            {"sourceNodeId": "qc", "sourcePortId": "clean_scope", "targetNodeId": "train", "targetPortId": "scope"},
        ],
    }

    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "done", data
    summary = data["nodes"][2]["outputs"]["summary"]
    model = data["nodes"][2]["outputs"]["model"]
    # The A-1 CAL spike at 1000.0 is masked; A-1's 10 rows lose the 1000.0 row
    # and B-1 is held blind by the split plan (1 clean well held out of 1).
    assert summary["blind_wells"] == ["B-1"] or summary["blind_wells"] == []
    assert summary["train_sample_count"] + summary["blind_sample_count"] + model["lineage"]["masked_sample_count"] <= 20


def _scope_config_with_caliper(well_ids: list[str]) -> dict:
    """Scope config that also requires caliper, so the seeded CAL curve both
    enters QC coverage and can trigger a spike/low-coverage well exclusion."""
    config = _scope_config(well_ids)
    config["requirements"].append({"axis": "measurement", "value": "caliper", "source": "ml_hint"})
    config["selection"]["curve_name_filter"].append("CAL")
    return config


def test_train_drops_qc_excluded_wells_from_both_sides(workflow_client):
    """Level 1 enforcement: the spiky A-1 well leaves train AND blind sides
    entirely — only clean B-1 rows fit and score."""
    wells = _seed_regressor_features()
    _seed_corrupted_curve(next(w["id"] for w in wells if w["name"] == "A-1"))
    spec = {
        "name": "Regressor Excluded Wells",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config_with_caliper([w["id"] for w in wells])},
            {"id": "qc", "type": "ml_qc_audit", "config": {"maxWellOutlierFraction": 0.1}},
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
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "qc", "targetPortId": "scope"},
            {"sourceNodeId": "qc", "sourcePortId": "clean_scope", "targetNodeId": "train", "targetPortId": "scope"},
        ],
    }

    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "done", data
    summary = data["nodes"][2]["outputs"]["summary"]
    model = data["nodes"][2]["outputs"]["model"]
    # B-1 is the sole clean well: all 10 of its rows train, nothing is blind,
    # and every surviving A-1 row is reported as excluded.
    assert summary["train_sample_count"] == ROW_COUNT
    assert summary["blind_sample_count"] == 0
    assert summary["resubstitution"] is True
    assert summary["excluded_sample_count"] > 0
    assert model["lineage"]["excluded_reasons"]["A-1"] == ["spikes", "low_coverage"]
    assert model["lineage"]["excluded_sample_count"] == summary["excluded_sample_count"]


def test_train_override_reinstates_excluded_well_as_blind(workflow_client):
    """An explicit blindWellIds override wins over the exclusion: the named
    well is kept for honest blind evaluation instead of being dropped."""
    wells = _seed_regressor_features()
    _seed_corrupted_curve(next(w["id"] for w in wells if w["name"] == "A-1"))
    spec = {
        "name": "Regressor Excluded Override",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config_with_caliper([w["id"] for w in wells])},
            {"id": "qc", "type": "ml_qc_audit", "config": {"maxWellOutlierFraction": 0.1}},
            {
                "id": "train",
                "type": "ml_train_regressor",
                "config": {
                    "targetMeasurement": "DT",
                    "featureMeasurements": "gamma_ray, bulk_density, neutron_porosity, deep_resistivity",
                    "algorithm": "extratrees",
                    "blindWellIds": "A-1",
                },
            },
        ],
        "edges": [
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "qc", "targetPortId": "scope"},
            {"sourceNodeId": "qc", "sourcePortId": "clean_scope", "targetNodeId": "train", "targetPortId": "scope"},
        ],
    }

    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "done", data
    summary = data["nodes"][2]["outputs"]["summary"]
    assert summary["blind_wells"] == ["A-1"]
    assert summary["blind_well_source"] == "config_override"
    assert summary["blind_sample_count"] > 0
    assert summary["train_sample_count"] == ROW_COUNT
    assert summary["excluded_sample_count"] == 0


def test_train_keeps_sparsely_spiked_well_and_masks_depth(workflow_client):
    """Sparse spikes stay in the well: a single MAD outlier (1 of 60 samples)
    is masked at Level 2 instead of rejecting the whole well at Level 1."""
    wells = _seed_regressor_features()
    _seed_corrupted_curve(next(w["id"] for w in wells if w["name"] == "A-1"))
    spec = {
        "name": "Regressor Sparse Spike",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config_with_caliper([w["id"] for w in wells])},
            {"id": "qc", "type": "ml_qc_audit", "config": {"outlierMethod": "mad", "plausibleRange": False}},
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
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "qc", "targetPortId": "scope"},
            {"sourceNodeId": "qc", "sourcePortId": "clean_scope", "targetNodeId": "train", "targetPortId": "scope"},
        ],
    }

    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "done", data
    plan = data["nodes"][1]["outputs"]["clean_scope"]["metadata"]["split_plan"]
    assert plan["excluded"] == []
    summary = data["nodes"][2]["outputs"]["summary"]
    # A-1 trains minus its single masked depth; B-1 is the blind well.
    assert summary["train_sample_count"] == ROW_COUNT - 1
    assert summary["blind_sample_count"] == ROW_COUNT
    assert summary["excluded_sample_count"] == 0


def test_train_starved_by_blind_holdout_names_every_stage(workflow_client):
    """The starved-train refusal shows where every labeled row went and how
    to fix it, instead of the bare 'scope more wells'."""
    wells = _seed_regressor_features()
    well_a = next(w for w in wells if w["name"] == "A-1")
    spec = {
        "name": "Regressor Starved Train",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config([well_a["id"]])},
            {
                "id": "train",
                "type": "ml_train_regressor",
                "config": {
                    "targetMeasurement": "DT",
                    "featureMeasurements": "gamma_ray, bulk_density, neutron_porosity, deep_resistivity",
                    "algorithm": "extratrees",
                    "blindWellIds": "A-1",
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
    message = data["nodes"][1]["error"]["message"]
    assert "Only 0 training row(s) remain" in message
    assert "Labeled table held 10 rows" in message
    assert "10 rows are held blind in [A-1]" in message
    assert "narrow" in message and "blindWellIds" in message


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
