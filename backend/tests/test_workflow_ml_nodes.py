from __future__ import annotations

import uuid

from database.connection import get_db
from tests.workflow_fixtures import workflow_client  # noqa: F401


def test_workflow_pca_node_runs_from_scope_oracle(workflow_client):
    with get_db.locked_connection() as conn:
        well_id = _seed_ml_features(conn)
    spec = _spec("ml_pca", {
        "featureMeasurements": "gamma_ray, bulk_density, neutron_porosity",
        "nComponents": 2,
        "writeEnabled": False,
        "curveName": "PCA",
    }, well_id)

    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "done", data
    outputs = data["nodes"][1]["outputs"]
    assert outputs["summary"]["component_count"] == 2
    assert outputs["summary"]["sample_count"] == 5
    assert len(outputs["components"]) == 2
    assert outputs["components"][0]["curve_name"] == "PCA_PC1"
    assert outputs["model"]["feature_names"] == ["gamma_ray", "bulk_density", "neutron_porosity"]


def test_workflow_cluster_node_runs_from_scope_oracle(workflow_client):
    with get_db.locked_connection() as conn:
        well_id = _seed_ml_features(conn)
    spec = _spec("ml_cluster_analysis", {
        "featureMeasurements": "gamma_ray, bulk_density, neutron_porosity",
        "algorithm": "kmeans",
        "nClusters": 2,
        "randomState": 7,
        "writeEnabled": False,
        "curveName": "CLUSTER",
    }, well_id)

    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "done", data
    outputs = data["nodes"][1]["outputs"]
    assert outputs["summary"]["algorithm"] == "kmeans"
    assert outputs["summary"]["sample_count"] == 5
    assert outputs["clusters"]["curve_name"] == "CLUSTER"
    assert set(outputs["model"]["cluster_counts"]) <= {"0", "1"}


def _spec(node_type: str, config: dict, well_id: str) -> dict:
    return {
        "name": "ML Workflow",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config(well_id)},
            {"id": "ml", "type": node_type, "config": config},
        ],
        "edges": [
            {
                "sourceNodeId": "scope",
                "sourcePortId": "scope",
                "targetNodeId": "ml",
                "targetPortId": "scope",
            }
        ],
    }


def _scope_config(well_id: str) -> dict:
    return {
        "requirements": [
            {"axis": "measurement", "value": "gamma_ray", "source": "ml_hint"},
            {"axis": "measurement", "value": "bulk_density", "source": "ml_hint"},
            {"axis": "measurement", "value": "neutron_porosity", "source": "ml_hint"},
        ],
        "selection": {
            "well_ids": [well_id],
            "dataset_name_filter": ["FINAL"],
            "curve_name_filter": ["GAMMA", "RHOB", "NPHI"],
            "interval": {"mode": "full_dataset", "zonation_dataset_id": None, "zone_ids": []},
        },
    }


def _seed_ml_features(conn) -> str:
    row = conn.execute(
        "SELECT well_id, dataset_id, loaded_by FROM curves WHERE curve_name = 'GAMMA' LIMIT 1"
    ).fetchone()
    for name, measurement, unit, values in [
        ("RHOB", "bulk_density", "g/cc", [2.31, 2.33, 2.36, 2.39, 2.42]),
        ("NPHI", "neutron_porosity", "v/v", [0.32, 0.30, 0.27, 0.24, 0.21]),
    ]:
        curve_id = str(uuid.uuid4())
        conn.execute(
            "INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_name_original, "
            "curve_type, unit_original, unit, depth_from, depth_to, point_count, measurement, loaded_by) "
            "VALUES (?, ?, ?, ?, ?, 'raw', ?, ?, 1000, 1002, 5, ?, ?)",
            [curve_id, row[1], row[0], name, name, unit, unit, measurement, row[2]],
        )
        for idx, value in enumerate(values):
            depth = 1000.0 + (0.5 * idx)
            conn.execute(
                "INSERT INTO curve_data VALUES (?, ?, ?, ?, ?, ?, 0)",
                [curve_id, depth, depth, value, value, unit],
            )
    return row[0]
