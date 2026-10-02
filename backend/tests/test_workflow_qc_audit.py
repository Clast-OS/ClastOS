from __future__ import annotations

import uuid

from database.connection import get_db
from tests.test_workflow_regressor import _scope_config, _seed_regressor_features
from tests.workflow_fixtures import workflow_client  # noqa: F401


def test_qc_audit_reports_clean_scope(workflow_client):
    """A healthy seeded scope audits with status ok and no issues."""
    wells = _seed_regressor_features()
    spec = {
        "name": "QC Workflow",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config([w["id"] for w in wells])},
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
    summary = data["nodes"][1]["outputs"]["summary"]
    assert summary["status"] == "ok"
    assert summary["issues"] == []
    assert summary["well_count"] == 2
    assert summary["curve_count"] == 2 * 5
    grx = next(curve for curve in summary["curves"] if curve["curve_name"] == "GRX")
    assert grx["sample_count"] == 10
    assert grx["valid_count"] == 10
    assert grx["flags"] == []
    coverage = {item["requirement"]: item for item in summary["feature_coverage"]}
    assert coverage["gamma_ray"]["wells_covered"] == 2
    assert coverage["DT"]["wells_covered"] == 2


def test_qc_audit_flags_outlier_gap_missing_and_coverage(workflow_client):
    """One corrupted curve (outlier, depth gap, flagged sample) plus a requirement
    missing from half the wells turns the report into a warning with named issues."""
    wells = _seed_regressor_features()
    well_a = next(w for w in wells if w["name"] == "A-1")
    _seed_corrupted_curve(well_a["id"])
    config = _scope_config([w["id"] for w in wells])
    config["requirements"].append({"axis": "measurement", "value": "caliper", "source": "ml_hint"})
    config["selection"]["curve_name_filter"].append("CAL")
    spec = {
        "name": "QC Workflow",
        "nodes": [
            {"id": "scope", "type": "scope", "config": config},
            {"id": "qc", "type": "ml_qc_audit", "config": {"outlierSigmas": 2, "depthGapFactor": 5}},
        ],
        "edges": [
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "qc", "targetPortId": "scope"},
        ],
    }

    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "done", data
    summary = data["nodes"][1]["outputs"]["summary"]
    assert summary["status"] == "warning"
    issues = "\n".join(summary["issues"])
    assert "CAL" in issues
    assert "depth gap" in issues
    assert "outlier" in issues
    assert "missing or quality-flagged" in issues
    assert "'caliper' resolves in 1 of 2 wells" in issues
    cal = next(curve for curve in summary["curves"] if curve["curve_name"] == "CAL")
    assert set(cal["flags"]) == {"missing_samples", "depth_gaps", "outliers"}
    assert cal["stats"]["depth_gap_count"] == 1
    assert cal["missing_count"] == 1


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
