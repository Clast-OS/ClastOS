"""Crossplot filter tests: depth range, curve expression, formation, cluster."""
import json
import uuid
from typing import Any

from database.connection import get_db


def test_depth_range_filter(crossplot_client, seeded_crossplot_project: dict[str, Any]) -> None:
    data = seeded_crossplot_project
    filters = [{"filterId": "f1", "type": "depth_range", "depthFrom": 100.5, "depthTo": 101.5, "logic": "AND", "enabled": True, "inverted": False}]
    response = crossplot_client.get("/crossplot/data", params={"well_ids": data["well_id"], "x_curve": "NEU", "y_curve": "DEN", "filters": json.dumps(filters)})
    passes = {p["depth"]: p["passes_filters"] for p in response.json()["points"]}
    assert passes[100.5] is True
    assert passes[100.0] is False


def test_curve_expression_filter_single_condition(crossplot_client, seeded_crossplot_project: dict[str, Any]) -> None:
    data = seeded_crossplot_project
    filters = [{"filterId": "f2", "type": "curve_expression", "expressionCurveId": data["curve_ids"]["GR"], "conditions": [{"operator": "<", "value": 50, "logic": "AND"}], "logic": "AND", "enabled": True, "inverted": False}]
    response = crossplot_client.get("/crossplot/data", params={"well_ids": data["well_id"], "x_curve": "NEU", "y_curve": "DEN", "filters": json.dumps(filters)})
    passing = [p for p in response.json()["points"] if p["passes_filters"]]
    assert len(passing) >= 1


def test_curve_expression_filter_compound_and(crossplot_client, seeded_crossplot_project: dict[str, Any]) -> None:
    data = seeded_crossplot_project
    filters = [{"filterId": "f3", "type": "curve_expression", "expressionCurveId": data["curve_ids"]["DEN"], "conditions": [{"operator": ">", "value": 2.31, "logic": "AND"}, {"operator": "<", "value": 2.37, "logic": "AND"}], "logic": "AND", "enabled": True, "inverted": False}]
    response = crossplot_client.get("/crossplot/data", params={"well_ids": data["well_id"], "x_curve": "NEU", "y_curve": "DEN", "filters": json.dumps(filters)})
    passing = [p for p in response.json()["points"] if p["passes_filters"]]
    assert len(passing) > 0


def test_curve_expression_filter_resolves_selected_curve_per_well(
    crossplot_client,
    seeded_crossplot_project: dict[str, Any],
) -> None:
    data = seeded_crossplot_project
    filters = [{
        "filterId": "f3-multiwell",
        "type": "curve_expression",
        "expressionCurveId": data["curve_ids"]["GR"],
        "expressionCurveName": "GR",
        "conditions": [{"operator": "<", "value": 30, "logic": "AND"}],
        "logic": "AND",
        "enabled": True,
        "inverted": False,
    }]
    response = crossplot_client.get(
        "/crossplot/data",
        params={
            "well_ids": f"{data['well_id']},{data['well2_id']}",
            "x_curve": "NEU",
            "y_curve": "DEN",
            "filters": json.dumps(filters),
        },
    )
    passing = [point for point in response.json()["points"] if point["passes_filters"]]
    assert len(passing) == 3
    assert {point["well_id"] for point in passing} == {data["well_id"], data["well2_id"]}


def test_formation_filter_no_tops_passes_all(crossplot_client, seeded_crossplot_project: dict[str, Any]) -> None:
    data = seeded_crossplot_project
    filters = [{"filterId": "f4", "type": "formation", "formationNames": ["Brent"], "logic": "AND", "enabled": True, "inverted": False}]
    response = crossplot_client.get("/crossplot/data", params={"well_ids": data["well_id"], "x_curve": "NEU", "y_curve": "DEN", "filters": json.dumps(filters)})
    assert all(p["passes_filters"] for p in response.json()["points"])


def test_formation_filter_with_tops_filters_correctly(crossplot_client, seeded_crossplot_project: dict[str, Any]) -> None:
    data = seeded_crossplot_project
    conn = get_db.get_connection()
    dataset_id = str(uuid.uuid4())
    conn.execute("INSERT INTO datasets (dataset_id, well_id, dataset_name, dataset_type, depth_type, date_loaded, loaded_by) VALUES (?, ?, 'Formation Tops', 'formation_tops', 'MD', CURRENT_TIMESTAMP, ?)", [dataset_id, data["well_id"], data["user_id"]])
    dept_curve_id = str(uuid.uuid4())
    conn.execute("INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_type, unit, depth_from, depth_to, point_count, date_loaded, loaded_by) VALUES (?, ?, ?, 'DEPT', 'float', 'm', 100.5, 101.5, 2, CURRENT_TIMESTAMP, ?)", [dept_curve_id, dataset_id, data["well_id"], data["user_id"]])
    tops_curve_id = str(uuid.uuid4())
    conn.execute("INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_type, unit, depth_from, depth_to, point_count, date_loaded, loaded_by) VALUES (?, ?, ?, 'TOPS', 'text', 'text', 100.5, 101.5, 2, CURRENT_TIMESTAMP, ?)", [tops_curve_id, dataset_id, data["well_id"], data["user_id"]])
    conn.execute("INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) VALUES (?, 100.5, 100.5, 100.5, 100.5, 'm', 0)", [dept_curve_id])
    conn.execute("INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) VALUES (?, 101.5, 101.5, 101.5, 101.5, 'm', 0)", [dept_curve_id])
    conn.execute("INSERT INTO text_curve_data (curve_id, depth, value, quality_flag) VALUES (?, 100.5, 'Brent', 0)", [tops_curve_id])
    conn.execute("INSERT INTO text_curve_data (curve_id, depth, value, quality_flag) VALUES (?, 101.5, 'Statfjord', 0)", [tops_curve_id])

    filters = [{"filterId": "f5", "type": "formation", "formationNames": ["Brent"], "logic": "AND", "enabled": True, "inverted": False}]
    response = crossplot_client.get("/crossplot/data", params={"well_ids": data["well_id"], "x_curve": "NEU", "y_curve": "DEN", "filters": json.dumps(filters)})
    passes = {p["depth"]: p["passes_filters"] for p in response.json()["points"]}
    assert passes[100.5] is True
    assert passes[100.0] is False


def test_cluster_filter(crossplot_client, seeded_crossplot_project: dict[str, Any]) -> None:
    data = seeded_crossplot_project
    filters = [{"filterId": "f6", "type": "cluster", "clusterCurveId": data["curve_ids"]["CLUSTER"], "clusterIds": [1], "logic": "AND", "enabled": True, "inverted": False}]
    response = crossplot_client.get("/crossplot/data", params={"well_ids": data["well_id"], "x_curve": "NEU", "y_curve": "DEN", "filters": json.dumps(filters)})
    passing = [p for p in response.json()["points"] if p["passes_filters"]]
    assert all(p["depth"] in [100.5, 101.0] for p in passing)


def test_filter_status_reports_active_and_inactive_filters(crossplot_client, seeded_crossplot_project: dict[str, Any]) -> None:
    data = seeded_crossplot_project
    filters = [
        {"filterId": "f-active", "type": "depth_range", "depthFrom": 100.5, "depthTo": 101.5, "logic": "AND", "enabled": True, "inverted": False},
        # No tops exist for this formation name, so the formation filter
        # deactivates and passes everything server-side.
        {"filterId": "f-inactive", "type": "formation", "formationNames": ["NoSuchFormation"], "logic": "AND", "enabled": True, "inverted": False},
    ]
    response = crossplot_client.get("/crossplot/data", params={"well_ids": data["well_id"], "x_curve": "NEU", "y_curve": "DEN", "filters": json.dumps(filters)})
    assert response.status_code == 200
    status = {(item["well_id"], item["filter_id"]): item["active"] for item in response.json()["filter_status"]}
    assert status[(data["well_id"], "f-active")] is True
    assert status[(data["well_id"], "f-inactive")] is False
