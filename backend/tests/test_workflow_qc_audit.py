from __future__ import annotations

import uuid

import pytest

from database.connection import get_db
from tests.test_workflow_regressor import _scope_config, _seed_regressor_features, _seed_third_well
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


def test_qc_emits_clean_scope_with_split_plan(workflow_client):
    """The clean_scope port ships a filtered scope copy whose metadata carries
    the split plan: one clean well held out as blind, none excluded."""
    wells = _seed_regressor_features()
    spec = {
        "name": "QC Split Workflow",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config([w["id"] for w in wells])},
            {"id": "qc", "type": "ml_qc_audit", "config": {"blindWellCount": 1}},
        ],
        "edges": [
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "qc", "targetPortId": "scope"},
        ],
    }

    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "done", data
    outputs = data["nodes"][1]["outputs"]
    clean = outputs["clean_scope"]
    assert len(clean["resolved"]) == len(outputs["summary"]["curves"])
    plan = clean["metadata"]["split_plan"]
    assert plan["status"] == "ok"
    assert plan["blind_wells"] == ["B-1"]
    assert plan["train_wells"] == ["A-1"]
    assert plan["excluded"] == []
    assert plan["plan_id"].startswith("qc_plan_")
    assert clean["metadata"]["qc_feature_coverage"]


def _scope_config_with_cal(well_ids: list[str]) -> dict:
    """Scope config that also resolves the corrupted CAL curve."""
    config = _scope_config(well_ids)
    config["requirements"].append({"axis": "measurement", "value": "caliper", "source": "ml_hint"})
    config["selection"]["curve_name_filter"].append("CAL")
    return config


def test_qc_split_plan_rejects_spiked_well(workflow_client):
    """A well with an outlier spike is excluded from both train and blind."""
    wells = _seed_regressor_features()
    _seed_corrupted_curve(next(w["id"] for w in wells if w["name"] == "A-1"))
    spec = {
        "name": "QC Reject Workflow",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config_with_cal([w["id"] for w in wells])},
            # Default plausible range flags every CAL sample in A-1: plenty to
            # trip the spike rejection at well level (pinned 0.1: the default
            # keeps rejection off for quick runs).
            {"id": "qc", "type": "ml_qc_audit", "config": {"outlierSigmas": 2, "maxWellOutlierFraction": 0.1}},
        ],
        "edges": [
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "qc", "targetPortId": "scope"},
        ],
    }

    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "done", data
    plan = data["nodes"][1]["outputs"]["clean_scope"]["metadata"]["split_plan"]
    assert [entry["well_name"] for entry in plan["excluded"]] == ["A-1"]
    assert "spikes" in plan["excluded"][0]["reasons"]
    assert "A-1" not in plan["train_wells"]
    assert "A-1" not in plan["blind_wells"]


def _run_qc_plan(workflow_client, well_ids: list[str], config: dict) -> dict:
    spec = {
        "name": "QC Fraction Workflow",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config_with_cal(well_ids)},
            {"id": "qc", "type": "ml_qc_audit", "config": config},
        ],
        "edges": [
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "qc", "targetPortId": "scope"},
        ],
    }
    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()
    assert response.status_code == 200
    assert data["status"] == "done", data
    return data["nodes"][1]["outputs"]


def test_qc_outlier_fraction_disables_rejection(workflow_client):
    """maxWellOutlierFraction >= 1 keeps every well a candidate: the
    contaminated well still trains, and its spike depths stay masked."""
    wells = _seed_regressor_features()
    _seed_corrupted_curve(next(w["id"] for w in wells if w["name"] == "A-1"))
    outputs = _run_qc_plan(
        workflow_client,
        [w["id"] for w in wells],
        {"outlierSigmas": 2, "maxWellOutlierFraction": 1},
    )
    plan = outputs["clean_scope"]["metadata"]["split_plan"]
    assert plan["excluded"] == []
    assert plan["train_wells"] == ["A-1"]
    assert plan["blind_wells"] == ["B-1"]
    assert outputs["summary"]["thresholds"]["max_well_outlier_fraction"] is None
    cal = next(entry for entry in plan["masked_intervals"] if entry["curve_name"] == "CAL")
    assert 1000.0 in cal["exclude_depths"]


def test_qc_outlier_fraction_zero_is_strict(workflow_client):
    """maxWellOutlierFraction 0 rejects on any flagged sample: the single
    MAD spike is enough to exclude the well."""
    wells = _seed_regressor_features()
    _seed_corrupted_curve(next(w["id"] for w in wells if w["name"] == "A-1"))
    outputs = _run_qc_plan(
        workflow_client,
        [w["id"] for w in wells],
        {"outlierMethod": "mad", "plausibleRange": False, "maxWellOutlierFraction": 0},
    )
    plan = outputs["clean_scope"]["metadata"]["split_plan"]
    assert [entry["well_name"] for entry in plan["excluded"]] == ["A-1"]


def test_qc_outlier_fraction_invalid_falls_back_to_default(workflow_client):
    """Unparseable or negative values behave as the default (rejection off)
    instead of failing or silently rejecting wells."""
    wells = _seed_regressor_features()
    _seed_corrupted_curve(next(w["id"] for w in wells if w["name"] == "A-1"))
    for raw in ("abc", -0.5):
        outputs = _run_qc_plan(
            workflow_client,
            [w["id"] for w in wells],
            {"outlierSigmas": 2, "maxWellOutlierFraction": raw},
        )
        plan = outputs["clean_scope"]["metadata"]["split_plan"]
        assert plan["excluded"] == []
        assert outputs["summary"]["thresholds"]["max_well_outlier_fraction"] == 1


def test_qc_split_plan_masks_outlier_depths(workflow_client):
    """Level 2: outlier depths become explicit exclude_depths in the plan."""
    wells = _seed_regressor_features()
    _seed_corrupted_curve(next(w["id"] for w in wells if w["name"] == "A-1"))
    spec = {
        "name": "QC Mask Workflow",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config_with_cal([w["id"] for w in wells])},
            {"id": "qc", "type": "ml_qc_audit", "config": {"outlierMethod": "mad", "plausibleRange": False}},
        ],
        "edges": [
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "qc", "targetPortId": "scope"},
        ],
    }

    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "done", data
    plan = data["nodes"][1]["outputs"]["clean_scope"]["metadata"]["split_plan"]
    cal = next(entry for entry in plan["masked_intervals"] if entry["curve_name"] == "CAL")
    assert cal["well_name"] == "A-1"
    assert 1000.0 in cal["exclude_depths"]
    assert cal["reason"] == "qc_outlier"


def _scope_config_with_cal_in(well_ids: list[str]) -> dict:
    return _scope_config_with_cal(well_ids)


def test_qc_train_limits_exclude_blind_wells(workflow_client):
    """Leakage guard: train_limits name only train wells; blind wells never
    influence the statistical limits. Three wells so one stays blind and two
    form the train side."""
    wells = _seed_regressor_features() + [_seed_third_well()]
    spec = {
        "name": "QC Limits Workflow",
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
    plan = summary["split_plan"]
    assert plan["blind_wells"] == ["C-1"]
    limits = summary["train_limits"]
    assert limits["well_names"] == ["A-1", "B-1"]
    assert all(curve["well_name"] in {"A-1", "B-1"} for curve in limits["curves"])
    assert all(curve["well_name"] != "C-1" for curve in limits["curves"])


def test_qc_train_curves_unaffected_by_blind_well_spike(workflow_client):
    """Blind-independence: detection is per-curve plus config/seeded
    thresholds, so corrupting the blind well must not change the train wells'
    own reports or thresholds."""
    wells = _seed_regressor_features() + [_seed_third_well()]
    well_ids = [w["id"] for w in wells]
    before = _run_qc(workflow_client, well_ids, {})
    _seed_corrupted_curve(next(w["id"] for w in wells if w["name"] == "C-1"))
    after = _run_qc(workflow_client, well_ids, {})
    for well_name in ("A-1", "B-1"):
        before_curves = sorted(
            (c for c in before["curves"] if c["well_name"] == well_name),
            key=lambda c: c["curve_name"],
        )
        after_curves = sorted(
            (c for c in after["curves"] if c["well_name"] == well_name),
            key=lambda c: c["curve_name"],
        )
        assert [c["curve_name"] for c in before_curves] == [c["curve_name"] for c in after_curves]
        for old, new in zip(before_curves, after_curves):
            assert old["flags"] == new["flags"]
            assert old["stats"] == new["stats"]
            assert old["outlier_depths"] == new["outlier_depths"]
    assert before["thresholds"] == after["thresholds"]


def test_split_plan_limits_mismatch_rejected():
    """The train_limits check is load-bearing: a scope whose limits disagree
    with its split plan is refused instead of fitting on untrusted limits."""
    from services.workflow_regressor import validate_split_plan_consistency

    plan = {"train_wells": ["A-1"], "blind_wells": ["B-1"], "excluded": []}
    matching = {
        "resolved": [],
        "metadata": {
            "split_plan": plan,
            "train_limits": {"well_names": ["A-1"], "curves": []},
        },
    }
    validate_split_plan_consistency(matching)
    validate_split_plan_consistency({"resolved": []})
    validate_split_plan_consistency({"resolved": [], "metadata": {"split_plan": plan}})
    tampered = {
        "resolved": [],
        "metadata": {
            "split_plan": plan,
            "train_limits": {"well_names": ["A-1", "B-1"], "curves": []},
        },
    }
    with pytest.raises(ValueError, match="disagree on the train wells"):
        validate_split_plan_consistency(tampered)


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
    assert set(cal["flags"]) == {"missing_samples", "depth_gaps", "outliers", "out_of_range"}
    assert cal["stats"]["depth_gap_count"] == 1
    assert cal["missing_count"] == 1
    # Visual payload: the 400.0 spike at 1000 ft is the lone 2-sigma outlier;
    # the flagged sample and the 7x gap split the valid coverage in two.
    # (Default plausible-range check additionally flags every CAL sample:
    # 50 in API sits outside the seeded caliper range.)
    assert cal["outlier_depths"][0] == 1000.0
    assert len(cal["outlier_depths"]) == 9
    assert cal["valid_intervals"] == [[1000.0, 1001.5], [1002.5, 1004.0], [1007.0, 1007.0]]


def _run_qc(workflow_client, well_ids: list[str], config: dict) -> dict:
    scope_config = _scope_config(well_ids)
    scope_config["requirements"].append({"axis": "measurement", "value": "caliper", "source": "ml_hint"})
    scope_config["selection"]["curve_name_filter"].append("CAL")
    spec = {
        "name": "QC Methods",
        "nodes": [
            {"id": "scope", "type": "scope", "config": scope_config},
            {"id": "qc", "type": "ml_qc_audit", "config": config},
        ],
        "edges": [
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "qc", "targetPortId": "scope"},
        ],
    }
    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()
    assert response.status_code == 200
    assert data["status"] == "done", data
    return data["nodes"][1]["outputs"]["summary"]


def _cal_curve(summary: dict) -> dict:
    return next(curve for curve in summary["curves"] if curve["curve_name"] == "CAL")


def test_qc_outlier_methods_agree_on_spike(workflow_client):
    """MAD and IQR catch the 400 spike the mean-based z-score masks at k=4."""
    from tests.test_workflow_regressor import _seed_regressor_features

    wells = _seed_regressor_features()
    well_ids = [w["id"] for w in wells]
    _seed_corrupted_curve(next(w["id"] for w in wells if w["name"] == "A-1"))
    zscore = _cal_curve(_run_qc(workflow_client, well_ids, {"outlierMethod": "zscore", "outlierSigmas": 4, "plausibleRange": False}))
    assert "outliers" not in zscore["flags"]
    mad = _cal_curve(_run_qc(workflow_client, well_ids, {"outlierMethod": "mad", "plausibleRange": False}))
    assert mad["stats"]["outlier_method"] == "mad"
    assert mad["outlier_depths"] == [1000.0]
    iqr = _cal_curve(_run_qc(workflow_client, well_ids, {"outlierMethod": "iqr", "plausibleRange": False}))
    assert iqr["outlier_depths"] == [1000.0]


def test_qc_rejects_unknown_outlier_method(workflow_client):
    from tests.test_workflow_regressor import _seed_regressor_features

    wells = _seed_regressor_features()
    spec = {
        "name": "QC Bad Method",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _scope_config([w["id"] for w in wells])},
            {"id": "qc", "type": "ml_qc_audit", "config": {"outlierMethod": "isolation_forest"}},
        ],
        "edges": [
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "qc", "targetPortId": "scope"},
        ],
    }
    response = workflow_client.post("/workflow/run", json={"spec": spec})
    assert response.json()["status"] == "error"


def test_qc_rolling_window_catches_local_spike(workflow_client):
    """A mid-curve spike drowned globally (k=100) still trips the local window."""
    from tests.test_workflow_regressor import _seed_regressor_features

    wells = _seed_regressor_features()
    well_id = next(w["id"] for w in wells if w["name"] == "A-1")
    _seed_mid_spike(well_id)
    well_ids = [w["id"] for w in wells]
    scope_config = _scope_config(well_ids)
    scope_config["selection"]["curve_name_filter"].append("MSP")
    spec = {
        "name": "QC Rolling",
        "nodes": [
            {"id": "scope", "type": "scope", "config": scope_config},
            {"id": "qc", "type": "ml_qc_audit", "config": {"outlierMethod": "zscore", "outlierSigmas": 100, "rollingWindow": 5}},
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
    spike = next(curve for curve in summary["curves"] if curve["curve_name"] == "MSP")
    assert spike["outlier_depths"] == [1005.0]


def _seed_mid_spike(well_id: str) -> None:
    """21 flat gamma samples with a 400 spike at index 10 (depth 1005)."""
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
            "VALUES (?, ?, ?, 'MSP', 'MSP', 'raw', 'gAPI', 'gAPI', 1000, 1010, 21, 'gamma_ray', ?)",
            [curve_id, dataset_id, well_id, loaded_by],
        )
        for index in range(21):
            depth = 1000.0 + 0.5 * index
            value = 400.0 if index == 10 else 50.0
            conn.execute(
                "INSERT INTO curve_data VALUES (?, ?, ?, ?, ?, ?, 0)",
                [curve_id, depth, depth, value, value, "gAPI"],
            )


def test_qc_plausible_range_flags_caliper_spike(workflow_client):
    from tests.test_workflow_regressor import _seed_regressor_features

    wells = _seed_regressor_features()
    well_ids = [w["id"] for w in wells]
    _seed_corrupted_curve(next(w["id"] for w in wells if w["name"] == "A-1"))
    summary = _run_qc(workflow_client, well_ids, {"plausibleRange": True})
    cal = _cal_curve(summary)
    assert "out_of_range" in cal["flags"]
    assert cal["stats"]["out_of_range_count"] >= 1
    assert any("plausible range" in issue and "CAL" in issue for issue in summary["issues"])
    off = _run_qc(workflow_client, well_ids, {"plausibleRange": False})
    assert "out_of_range" not in _cal_curve(off)["flags"]


def test_qc_summary_flags_outliers_per_well(workflow_client):
    from tests.test_workflow_regressor import _seed_regressor_features

    wells = _seed_regressor_features()
    well_ids = [w["id"] for w in wells]
    _seed_corrupted_curve(next(w["id"] for w in wells if w["name"] == "A-1"))
    summary = _run_qc(workflow_client, well_ids, {"outlierMethod": "mad"})
    assert summary["well_count"] == 2
    flagged = next(well for well in summary["wells"] if well["well_name"] == "A-1")
    assert "outliers" in flagged["flags"]
    assert "out_of_range" in flagged["flags"]
    assert flagged["outlier_count"] >= 1
    assert flagged["curve_count"] >= 1
    clean = next(well for well in summary["wells"] if well["well_name"] == "B-1")
    assert clean["outlier_count"] == 0
    assert "outliers" not in clean["flags"]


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


def test_qc_method_thresholds_are_per_method():
    """Each detector has its own scale: the shared k is gone."""
    import numpy as np

    from services.workflow_qc import _method_outlier_mask, _method_threshold

    assert _method_threshold({}, "zscore", 4.0) == 4.0
    assert _method_threshold({"madThreshold": 7.0}, "mad", 4.0) == 7.0
    assert _method_threshold({}, "mad", 4.0) == 3.5
    assert _method_threshold({"iqrFences": 3.0}, "iqr", 4.0) == 3.0
    assert _method_threshold({}, "iqr", 4.0) == 1.5

    spread = np.array([10.0, 11.0, 12.0, 13.0, 14.0, 15.0, 16.0, 100.0])
    assert _method_outlier_mask(spread, "zscore", 2.0).tolist() == [False] * 7 + [True]
    assert _method_outlier_mask(spread, "zscore", 4.0).sum() == 0
    assert _method_outlier_mask(spread, "mad", 3.5).tolist() == [False] * 7 + [True]
    assert _method_outlier_mask(spread, "mad", 100.0).sum() == 0
    assert _method_outlier_mask(spread, "iqr", 1.5).tolist() == [False] * 7 + [True]
    assert _method_outlier_mask(spread, "iqr", 100.0).sum() == 0


def test_qc_method_threshold_reaches_summary(workflow_client):
    from tests.test_workflow_regressor import _seed_regressor_features

    wells = _seed_regressor_features()
    summary = _run_qc(workflow_client, [w["id"] for w in wells], {"outlierMethod": "mad", "madThreshold": 7.0})
    assert summary["thresholds"]["outlier_method"] == "mad"
    assert summary["thresholds"]["outlier_threshold"] == 7.0
