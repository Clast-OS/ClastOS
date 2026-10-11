from __future__ import annotations

from tests.test_workflow_regressor import _scope_config, _seed_regressor_features, _seed_third_well
from tests.workflow_fixtures import workflow_client  # noqa: F401
from database.connection import get_db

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


def test_benchmark_inherits_scope_features_when_empty(workflow_client):
    """Target-only config inherits Scope requirements minus target."""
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
    assert data["status"] == "done", data
    assert data["nodes"][1]["outputs"]["summary"]["feature_names"] == [
        "gamma_ray", "bulk_density", "neutron_porosity", "deep_resistivity",
    ]


def test_benchmark_merges_same_measurement_mnemonics(workflow_client):
    """Same collapse as Train: GR + GR_1 requested while wells hold one each."""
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
        "name": "Benchmark Workflow",
        "nodes": [
            {"id": "scope", "type": "scope", "config": config},
            {
                "id": "benchmark",
                "type": "ml_model_benchmark",
                "config": {
                    "targetMeasurement": "DT",
                    "featureMeasurements": "GRX, bulk_density, neutron_porosity, deep_resistivity, GR_1",
                    "algorithms": "ridge",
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
    assert summary["feature_names"] == ["gamma_ray", "bulk_density", "neutron_porosity", "deep_resistivity"]
    assert summary["merged_features"] == {"gamma_ray": ["GRX", "GR_1"]}


def test_benchmark_accepts_clean_scope_and_ranks_train_wells_only(workflow_client):
    """Wired through the QC clean_scope port, the benchmark ranks on train
    wells only: blind B-1 never influences RMSE/R2, and the QC plan id rides
    on the summary. Three wells so two remain after the blind holdout."""
    wells = _seed_regressor_features() + [_seed_third_well()]
    spec = {
        "name": "Benchmark Clean Scope",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config([w["id"] for w in wells])},
            {"id": "qc", "type": "ml_qc_audit", "config": {}},
            {
                "id": "benchmark",
                "type": "ml_model_benchmark",
                "config": {
                    "targetMeasurement": "DT",
                    "featureMeasurements": FEATURES,
                    "algorithms": "extratrees",
                    "depthTolerance": 0.01,
                    "randomState": 42,
                },
            },
        ],
        "edges": [
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "qc", "targetPortId": "scope"},
            {"sourceNodeId": "qc", "sourcePortId": "clean_scope", "targetNodeId": "benchmark", "targetPortId": "scope"},
        ],
    }

    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "done", data
    summary = data["nodes"][2]["outputs"]["summary"]
    assert summary["well_count"] == 2
    assert summary["sample_count"] == 20
    per_well = summary["results"][0]["per_well"]
    assert {item["well_name"] for item in per_well} == {"A-1", "C-1"} or {
        item["well_name"] for item in per_well
    } == {"A-1", "B-1"}
    plan_id = data["nodes"][1]["outputs"]["clean_scope"]["metadata"]["split_plan"]["plan_id"]
    assert summary["qc_plan_id"] == plan_id


def test_benchmark_qc_coverage_ruling_flags_conflict(workflow_client):
    """When the benchmark drops a feature the QC Audit verified as covered,
    the summary carries the QC-wins ruling instead of the silent drop."""
    wells = _seed_regressor_features() + [_seed_third_well()]
    config = _scope_config([w["id"] for w in wells])
    config["requirements"].append({"axis": "measurement", "value": "caliper", "source": "ml_hint"})
    config["selection"]["curve_name_filter"].append("CAL")
    spec = {
        "name": "Benchmark Coverage Ruling",
        "nodes": [
            {"id": "scope", "type": "scope", "config": config},
            {"id": "qc", "type": "ml_qc_audit", "config": {"plausibleRange": False}},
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
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "qc", "targetPortId": "scope"},
            {"sourceNodeId": "qc", "sourcePortId": "clean_scope", "targetNodeId": "benchmark", "targetPortId": "scope"},
        ],
    }

    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "done", data
    summary = data["nodes"][2]["outputs"]["summary"]
    assert summary["dropped_features"] == ["caliper"]
    ruling = summary["feature_coverage_ruling"]
    assert ruling["rule"] == "qc_audit_wins"
    assert ruling["conflicting_features"] == ["caliper"]


def test_benchmark_without_qc_still_works(workflow_client):
    """Backwards compatible: a raw scope (no QC plan) benchmarks as before."""
    wells = _seed_regressor_features()
    spec = {
        "name": "Benchmark Raw Scope",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config([w["id"] for w in wells])},
            {
                "id": "benchmark",
                "type": "ml_model_benchmark",
                "config": {
                    "targetMeasurement": "DT",
                    "featureMeasurements": FEATURES,
                    "algorithms": "extratrees",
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
    assert summary["well_count"] == 2
    assert summary["qc_plan_id"] == ""
    assert summary["feature_coverage_ruling"] is None


def test_benchmark_ranks_catboost_native_categories(workflow_client):
    """R-06: CatBoost competes in LOWO with native well categories; the
    summary carries no indicator columns for it."""
    wells = _seed_regressor_features()
    spec = {
        "name": "Benchmark CatBoost",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config([w["id"] for w in wells])},
            {
                "id": "benchmark",
                "type": "ml_model_benchmark",
                "config": {
                    "targetMeasurement": "DT",
                    "featureMeasurements": FEATURES,
                    "algorithms": "catboost, extratrees",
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
    assert {result["algorithm"] for result in summary["results"]} == {"catboost", "extratrees"}
    assert summary["well_indicator_wells"] == []
    rmses = [result["rmse"] for result in summary["results"]]
    assert rmses == sorted(rmses)


def test_benchmark_ranks_ridge_gardner_with_indicators(workflow_client):
    """New algorithms compete in LOWO on equal footing: same folds, same
    well-indicator columns, ranked by pooled RMSE."""
    wells = _seed_regressor_features()
    spec = {
        "name": "Benchmark New Algorithms",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config([w["id"] for w in wells])},
            {
                "id": "benchmark",
                "type": "ml_model_benchmark",
                "config": {
                    "targetMeasurement": "DT",
                    "featureMeasurements": FEATURES,
                    "algorithms": "extratrees, ridge, gardner",
                    "wellIndicators": True,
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
    assert {result["algorithm"] for result in summary["results"]} == {"extratrees", "ridge", "gardner"}
    assert summary["well_indicator_wells"] == ["A-1", "B-1"]
    rmses = [result["rmse"] for result in summary["results"]]
    assert rmses == sorted(rmses)
    assert summary["best_algorithm"] == summary["results"][0]["algorithm"]


def test_benchmark_ranks_all_wave1_algorithms(workflow_client):
    """All Wave 1 algorithms participate in Benchmark LOWO shootout."""
    wells = _seed_regressor_features()
    spec = {
        "name": "Benchmark Wave 1 Shootout",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config([w["id"] for w in wells])},
            {
                "id": "benchmark",
                "type": "ml_model_benchmark",
                "config": {
                    "targetMeasurement": "DT",
                    "featureMeasurements": FEATURES,
                    "algorithms": "ridge, hgb, huber, bayesian_ridge, elasticnet, mlp",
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
    scored_algos = {result["algorithm"] for result in summary["results"]}
    assert scored_algos == {"ridge", "hgb", "huber", "bayesian_ridge", "elasticnet", "mlp"}
    rmses = [result["rmse"] for result in summary["results"]]
    assert rmses == sorted(rmses)
    assert summary["best_algorithm"] == summary["results"][0]["algorithm"]

