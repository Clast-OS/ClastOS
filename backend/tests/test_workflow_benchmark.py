from __future__ import annotations

from tests.test_workflow_regressor import _scope_config, _seed_regressor_features
from tests.workflow_fixtures import workflow_client  # noqa: F401

FEATURES = "gamma_ray, bulk_density, neutron_porosity, deep_resistivity"


def test_benchmark_ranks_algorithms_leave_one_well_out(workflow_client):
    """Both algorithms are scored out-of-fold per well and ranked by pooled RMSE."""
    wells = _seed_regressor_features()
    spec = {
        "name": "Benchmark Workflow",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config([w["id"] for w in wells])},
            {
                "id": "benchmark",
                "type": "ml_model_benchmark",
                "config": {
                    "targetMeasurement": "DT",
                    "featureMeasurements": FEATURES,
                    "algorithms": "random_forest, extratrees",
                    "depthTolerance": 0.01,
                    "randomState": 42,
                },
            },
        ],
        "edges": [
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "benchmark", "targetPortId": "scope"},
        ],
    }

    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "done", data
    summary = data["nodes"][1]["outputs"]["summary"]
    assert summary["cv_mode"] == "leave_one_well_out"
    assert summary["well_count"] == 2
    assert summary["sample_count"] == 20
    assert summary["target"] == "DT"
    assert {result["algorithm"] for result in summary["results"]} == {"random_forest", "extratrees"}
    assert summary["best_algorithm"] == summary["results"][0]["algorithm"]
    rmses = [result["rmse"] for result in summary["results"]]
    assert rmses == sorted(rmses)
    for result in summary["results"]:
        assert result["fold_count"] == 2
        assert result["resubstitution"] is False
        per_well = {item["well_name"]: item for item in result["per_well"]}
        assert set(per_well) == {"A-1", "B-1"}
        for item in per_well.values():
            assert item["sample_count"] == 10
            assert "rmse" in item and "r2" in item


def test_benchmark_reports_dropped_features(workflow_client):
    """Scope is the source of truth: unresolvable features are skipped and reported."""
    wells = _seed_regressor_features()
    spec = {
        "name": "Benchmark Workflow",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config([w["id"] for w in wells])},
            {
                "id": "benchmark",
                "type": "ml_model_benchmark",
                "config": {
                    "targetMeasurement": "DT",
                    "featureMeasurements": f"{FEATURES}, caliper",
                },
            },
        ],
        "edges": [
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "benchmark", "targetPortId": "scope"},
        ],
    }

    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "done", data
    summary = data["nodes"][1]["outputs"]["summary"]
    assert summary["dropped_features"] == ["caliper"]
    assert summary["feature_names"] == FEATURES.split(", ")


def test_benchmark_requires_two_wells(workflow_client):
    """A single well cannot produce out-of-fold scores: fail with guidance, not lies."""
    wells = _seed_regressor_features()
    train_well = next(w for w in wells if w["name"] == "A-1")
    spec = {
        "name": "Benchmark Workflow",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config([train_well["id"]])},
            {
                "id": "benchmark",
                "type": "ml_model_benchmark",
                "config": {"targetMeasurement": "DT", "featureMeasurements": FEATURES},
            },
        ],
        "edges": [
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "benchmark", "targetPortId": "scope"},
        ],
    }

    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "error", data
    message = data["nodes"][1]["error"]["message"]
    assert "at least 2 wells" in message


def test_benchmark_rejects_unknown_algorithm(workflow_client):
    wells = _seed_regressor_features()
    spec = {
        "name": "Benchmark Workflow",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config([w["id"] for w in wells])},
            {
                "id": "benchmark",
                "type": "ml_model_benchmark",
                "config": {
                    "targetMeasurement": "DT",
                    "featureMeasurements": FEATURES,
                    "algorithms": "extratrees, not_a_model",
                },
            },
        ],
        "edges": [
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "benchmark", "targetPortId": "scope"},
        ],
    }

    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "error", data
    message = data["nodes"][1]["error"]["message"]
    assert "Unsupported algorithm" in message
    assert "not_a_model" in message


def test_benchmark_requires_features_and_target(workflow_client):
    wells = _seed_regressor_features()
    spec = {
        "name": "Benchmark Workflow",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config([w["id"] for w in wells])},
            {"id": "benchmark", "type": "ml_model_benchmark", "config": {"targetMeasurement": "DT"}},
        ],
        "edges": [
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "benchmark", "targetPortId": "scope"},
        ],
    }

    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "error", data
    assert "No features selected" in data["nodes"][1]["error"]["message"]
