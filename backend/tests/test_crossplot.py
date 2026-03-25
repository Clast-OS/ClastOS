import json
import uuid
from pathlib import Path
from typing import Any

import duckdb
import pytest
from fastapi.testclient import TestClient

from database.connection import get_db, set_active_project
from database.schema import init_schema
from main import app


@pytest.fixture
def seeded_crossplot_project(tmp_path: Path) -> dict[str, Any]:
    project_path = tmp_path / "crossplot_project"
    project_path.mkdir()
    db_path = project_path / "project.duckdb"

    conn = duckdb.connect(str(db_path))
    init_schema(conn)
    get_db.initialize(str(db_path))

    user_id = str(uuid.uuid4())
    project_id = str(uuid.uuid4())
    well_id = str(uuid.uuid4())
    well2_id = str(uuid.uuid4())
    dataset_id = str(uuid.uuid4())
    dataset2_id = str(uuid.uuid4())

    conn.execute(
        "INSERT INTO users (user_id, username, machine_name, role) VALUES (?, 'tester', 'test-machine', 'admin')",
        [user_id],
    )
    conn.execute(
        """
        INSERT INTO projects (
            project_id, project_name, coordinate_system, depth_reference, unit_system, created_by, software_version
        ) VALUES (?, 'Crossplot Project', 'EPSG:4326', 'KB', 'm', ?, '0.1.0')
        """,
        [project_id, user_id],
    )
    conn.execute(
        "INSERT INTO wells (well_id, project_id, well_name, loaded_by) VALUES (?, ?, '15/9-19', ?)",
        [well_id, project_id, user_id],
    )
    conn.execute(
        "INSERT INTO wells (well_id, project_id, well_name, loaded_by) VALUES (?, ?, '31/2-7', ?)",
        [well2_id, project_id, user_id],
    )
    conn.execute(
        """
        INSERT INTO datasets (
            dataset_id, well_id, dataset_name, dataset_type, depth_from, depth_to, depth_type, loaded_by
        ) VALUES (?, ?, 'Raw LAS', 'raw', 100.0, 102.0, 'MD', ?)
        """,
        [dataset_id, well_id, user_id],
    )
    conn.execute(
        """
        INSERT INTO datasets (
            dataset_id, well_id, dataset_name, dataset_type, depth_from, depth_to, depth_type, loaded_by
        ) VALUES (?, ?, 'Run 2', 'raw', 100.0, 102.0, 'MD', ?)
        """,
        [dataset2_id, well2_id, user_id],
    )

    curve_ids = {
        "NEU": str(uuid.uuid4()),
        "DEN": str(uuid.uuid4()),
        "DEN_DUP": str(uuid.uuid4()),
        "GR": str(uuid.uuid4()),
        "RDEP": str(uuid.uuid4()),
        "CLUSTER": str(uuid.uuid4()),
        "NEU2": str(uuid.uuid4()),
        "DEN2": str(uuid.uuid4()),
        "GR2": str(uuid.uuid4()),
        "RDEP2": str(uuid.uuid4()),
    }

    def insert_curve(
        curve_id: str,
        well: str,
        dataset: str,
        name: str,
        original: str,
        unit: str,
        point_count: int,
    ) -> None:
        conn.execute(
            """
            INSERT INTO curves (
                curve_id, dataset_id, well_id, curve_name, curve_name_original, curve_type,
                unit_original, unit, depth_from, depth_to, point_count, min_value, max_value, mean_value, loaded_by
            ) VALUES (?, ?, ?, ?, ?, 'raw', ?, ?, 100.0, 102.0, ?, 0, 0, 0, ?)
            """,
            [curve_id, dataset, well, name, original, unit, unit, point_count, user_id],
        )

    insert_curve(curve_ids["NEU"], well_id, dataset_id, "NEU", "NEU", "V/V", 5)
    insert_curve(curve_ids["DEN"], well_id, dataset_id, "DEN", "RHOZ", "G/CC", 5)
    insert_curve(curve_ids["DEN_DUP"], well_id, dataset_id, "DEN", "RHOZ", "G/CC", 3)
    insert_curve(curve_ids["GR"], well_id, dataset_id, "GR", "GR", "GAPI", 5)
    insert_curve(curve_ids["RDEP"], well_id, dataset_id, "RDEP", "RDEP", "OHMM", 5)
    insert_curve(curve_ids["CLUSTER"], well_id, dataset_id, "CLUSTER_RF", "CLUSTER_RF", "ID", 5)

    insert_curve(curve_ids["NEU2"], well2_id, dataset2_id, "NEU", "NEU", "V/V", 5)
    insert_curve(curve_ids["DEN2"], well2_id, dataset2_id, "DEN", "RHOZ", "G/CC", 5)
    insert_curve(curve_ids["GR2"], well2_id, dataset2_id, "GR", "GR", "GAPI", 5)
    insert_curve(curve_ids["RDEP2"], well2_id, dataset2_id, "RDEP", "RDEP", "OHMM", 5)

    depths = [100.0, 100.5, 101.0, 101.5, 102.0]
    neu_values = [0.2, 0.25, 0.3, 0.35, None]
    den_values = [2.3, 2.32, 2.35, 2.37, 2.4]
    gr_values = [10.0, 50.0, None, 80.0, 20.0]
    rdep_values = [10.0, 20.0, 30.0, 40.0, 50.0]
    cluster_values = [0, 1, 1, 2, 2]

    for depth, value in zip(depths, neu_values):
        quality = 3 if value is None else 0
        conn.execute(
            "INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) VALUES (?, ?, ?, ?, ?, 'V/V', ?)",
            [curve_ids["NEU"], depth, depth, value, value, quality],
        )
    for depth, value in zip(depths, den_values):
        conn.execute(
            "INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) VALUES (?, ?, ?, ?, ?, 'G/CC', 0)",
            [curve_ids["DEN"], depth, depth, value, value],
        )
    for depth, value in zip(depths[:3], den_values[:3]):
        conn.execute(
            "INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) VALUES (?, ?, ?, ?, ?, 'G/CC', 0)",
            [curve_ids["DEN_DUP"], depth, depth, value, value],
        )
    for depth, value in zip(depths, gr_values):
        quality = 3 if value is None else 0
        conn.execute(
            "INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) VALUES (?, ?, ?, ?, ?, 'GAPI', ?)",
            [curve_ids["GR"], depth, depth, value, value, quality],
        )
    for depth, value in zip(depths, rdep_values):
        conn.execute(
            "INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) VALUES (?, ?, ?, ?, ?, 'OHMM', 0)",
            [curve_ids["RDEP"], depth, depth, value, value],
        )
    for depth, value in zip(depths, cluster_values):
        conn.execute(
            "INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) VALUES (?, ?, ?, ?, ?, 'ID', 0)",
            [curve_ids["CLUSTER"], depth, depth, value, value],
        )

    for depth, value in zip(depths, [0.22, 0.27, 0.31, 0.36, 0.41]):
        conn.execute(
            "INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) VALUES (?, ?, ?, ?, ?, 'V/V', 0)",
            [curve_ids["NEU2"], depth, depth, value, value],
        )
    for depth, value in zip(depths, [2.31, 2.33, 2.36, 2.38, 2.42]):
        conn.execute(
            "INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) VALUES (?, ?, ?, ?, ?, 'G/CC', 0)",
            [curve_ids["DEN2"], depth, depth, value, value],
        )
    for depth, value in zip(depths, [12.0, 52.0, 40.0, 70.0, 18.0]):
        conn.execute(
            "INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) VALUES (?, ?, ?, ?, ?, 'GAPI', 0)",
            [curve_ids["GR2"], depth, depth, value, value],
        )
    for depth, value in zip(depths, [12.0, 22.0, 32.0, 42.0, 52.0]):
        conn.execute(
            "INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) VALUES (?, ?, ?, ?, ?, 'OHMM', 0)",
            [curve_ids["RDEP2"], depth, depth, value, value],
        )

    alias_entries = [
        (str(uuid.uuid4()), "RHOZ", "DEN", "DEN", "bulk_density", "bulk density", "bulk_density"),
        (str(uuid.uuid4()), "RHOB", "DEN", "DEN", "bulk_density", "bulk density", "bulk_density"),
        (str(uuid.uuid4()), "NEU", "NEU", "NEU", "neutron_porosity", "neutron porosity", "neutron_porosity"),
        (str(uuid.uuid4()), "RDEP", "RDEP", "RDEP", "resistivity", "resistivity", "deep_resistivity"),
        (str(uuid.uuid4()), "GR", "GR", "GR", "gamma_ray", "gamma ray", "gamma_ray"),
    ]
    for alias_id, original_name, mnemonic, standard, property_id, property_name, quantity in alias_entries:
        conn.execute(
            """
            INSERT INTO pwls_properties (property_id, property_name, quantity_type, base_unit)
            VALUES (?, ?, ?, '')
            ON CONFLICT(property_id) DO NOTHING
            """,
            [property_id, property_name, quantity],
        )
        conn.execute(
            """
            INSERT INTO aliases (
                alias_id, original_name, mnemonic, standard_mnemonic, pwls_property_id,
                pwls_tool_class, quantity_type, confidence, source
            ) VALUES (?, ?, ?, ?, ?, '', ?, 'high', 'pwls')
            """,
            [alias_id, original_name, mnemonic, standard, property_id, quantity],
        )

    set_active_project(project_id, str(project_path), "Crossplot Project")

    return {
        "project_id": project_id,
        "well_id": well_id,
        "well2_id": well2_id,
        "dataset_id": dataset_id,
        "dataset2_id": dataset2_id,
        "curve_ids": curve_ids,
        "user_id": user_id,
    }


def test_single_well_returns_all_points_no_limit(seeded_crossplot_project: dict[str, Any]) -> None:
    client = TestClient(app)
    data = seeded_crossplot_project
    response = client.get(
        "/crossplot/data",
        params={
            "well_ids": data["well_id"],
            "x_curve": "NEU",
            "y_curve": "DEN",
        },
    )
    assert response.status_code == 200
    payload = response.json()
    assert payload["total_points"] == 4


def test_multi_well_points_tagged_with_well_id(seeded_crossplot_project: dict[str, Any]) -> None:
    client = TestClient(app)
    data = seeded_crossplot_project
    response = client.get(
        "/crossplot/data",
        params={
            "well_ids": f"{data['well_id']},{data['well2_id']}",
            "x_curve": "NEU",
            "y_curve": "DEN",
        },
    )
    payload = response.json()
    well_ids = {point["well_id"] for point in payload["points"]}
    assert data["well_id"] in well_ids
    assert data["well2_id"] in well_ids


def test_curve_resolved_by_exact_name(seeded_crossplot_project: dict[str, Any]) -> None:
    client = TestClient(app)
    data = seeded_crossplot_project
    response = client.get(
        "/crossplot/data",
        params={"well_ids": data["well_id"], "x_curve": "NEU", "y_curve": "DEN"},
    )
    payload = response.json()
    assert payload["wells"][0]["x_curve"]["resolved_via"] == "exact_match"


def test_curve_resolved_by_alias(seeded_crossplot_project: dict[str, Any]) -> None:
    client = TestClient(app)
    data = seeded_crossplot_project
    response = client.get(
        "/crossplot/data",
        params={"well_ids": data["well_id"], "x_curve": "RHOB", "y_curve": "NEU"},
    )
    payload = response.json()
    assert payload["wells"][0]["x_curve"]["resolved_via"] == "alias"


def test_curve_resolved_by_pwls_property_name(seeded_crossplot_project: dict[str, Any]) -> None:
    client = TestClient(app)
    data = seeded_crossplot_project
    response = client.get(
        "/crossplot/data",
        params={"well_ids": data["well_id"], "x_curve": "bulk density", "y_curve": "NEU"},
    )
    payload = response.json()
    assert payload["wells"][0]["x_curve"]["resolved_via"] == "pwls_property"


def test_ambiguous_returns_candidates_not_error(seeded_crossplot_project: dict[str, Any]) -> None:
    client = TestClient(app)
    data = seeded_crossplot_project
    response = client.get(
        "/crossplot/data",
        params={"well_ids": data["well_id"], "x_curve": "DEN", "y_curve": "NEU"},
    )
    payload = response.json()
    assert payload["ambiguous_matches"]


def test_null_quality_points_excluded(seeded_crossplot_project: dict[str, Any]) -> None:
    client = TestClient(app)
    data = seeded_crossplot_project
    response = client.get(
        "/crossplot/data",
        params={"well_ids": data["well_id"], "x_curve": "NEU", "y_curve": "DEN"},
    )
    payload = response.json()
    assert payload["total_points"] == 4


def test_color_curve_joined_at_matching_depths(seeded_crossplot_project: dict[str, Any]) -> None:
    client = TestClient(app)
    data = seeded_crossplot_project
    response = client.get(
        "/crossplot/data",
        params={
            "well_ids": data["well_id"],
            "x_curve": "NEU",
            "y_curve": "DEN",
            "color_curve": "GR",
        },
    )
    payload = response.json()
    null_c = [point for point in payload["points"] if point["depth"] == 101.0][0]
    assert null_c["c"] is None


def test_mineral_lines_for_density_neutron_only(seeded_crossplot_project: dict[str, Any]) -> None:
    client = TestClient(app)
    data = seeded_crossplot_project
    curve_ids = data["curve_ids"]
    response = client.get(
        "/crossplot/mineral-lines",
        params={"x_curve": curve_ids["NEU"], "y_curve": curve_ids["DEN"]},
    )
    assert len(response.json()["lines"]) == 3

    response = client.get(
        "/crossplot/mineral-lines",
        params={"x_curve": curve_ids["GR"], "y_curve": curve_ids["DEN"]},
    )
    assert response.json()["lines"] == []


def test_depth_range_filter(seeded_crossplot_project: dict[str, Any]) -> None:
    client = TestClient(app)
    data = seeded_crossplot_project
    filters = [{
        "filterId": "f1",
        "type": "depth_range",
        "depthFrom": 100.5,
        "depthTo": 101.5,
        "logic": "AND",
        "enabled": True,
        "inverted": False,
    }]
    response = client.get(
        "/crossplot/data",
        params={
            "well_ids": data["well_id"],
            "x_curve": "NEU",
            "y_curve": "DEN",
            "filters": json.dumps(filters),
        },
    )
    payload = response.json()
    passes = {point["depth"]: point["passes_filters"] for point in payload["points"]}
    assert passes[100.5] is True
    assert passes[100.0] is False


def test_curve_expression_filter_single_condition(seeded_crossplot_project: dict[str, Any]) -> None:
    client = TestClient(app)
    data = seeded_crossplot_project
    filters = [{
        "filterId": "f2",
        "type": "curve_expression",
        "expressionCurveId": data["curve_ids"]["GR"],
        "conditions": [{"operator": "<", "value": 50, "logic": "AND"}],
        "logic": "AND",
        "enabled": True,
        "inverted": False,
    }]
    response = client.get(
        "/crossplot/data",
        params={
            "well_ids": data["well_id"],
            "x_curve": "NEU",
            "y_curve": "DEN",
            "filters": json.dumps(filters),
        },
    )
    payload = response.json()
    passing = [point for point in payload["points"] if point["passes_filters"]]
    assert len(passing) >= 1


def test_curve_expression_filter_compound_and(seeded_crossplot_project: dict[str, Any]) -> None:
    client = TestClient(app)
    data = seeded_crossplot_project
    filters = [{
        "filterId": "f3",
        "type": "curve_expression",
        "expressionCurveId": data["curve_ids"]["DEN"],
        "conditions": [
            {"operator": ">", "value": 2.31, "logic": "AND"},
            {"operator": "<", "value": 2.37, "logic": "AND"},
        ],
        "logic": "AND",
        "enabled": True,
        "inverted": False,
    }]
    response = client.get(
        "/crossplot/data",
        params={
            "well_ids": data["well_id"],
            "x_curve": "NEU",
            "y_curve": "DEN",
            "filters": json.dumps(filters),
        },
    )
    payload = response.json()
    passing = [point for point in payload["points"] if point["passes_filters"]]
    assert len(passing) > 0


def test_formation_filter_no_tops_passes_all(seeded_crossplot_project: dict[str, Any]) -> None:
    client = TestClient(app)
    data = seeded_crossplot_project
    filters = [{
        "filterId": "f4",
        "type": "formation",
        "formationNames": ["Brent"],
        "logic": "AND",
        "enabled": True,
        "inverted": False,
    }]
    response = client.get(
        "/crossplot/data",
        params={
            "well_ids": data["well_id"],
            "x_curve": "NEU",
            "y_curve": "DEN",
            "filters": json.dumps(filters),
        },
    )
    payload = response.json()
    assert all(point["passes_filters"] for point in payload["points"])


def test_formation_filter_with_tops_filters_correctly(seeded_crossplot_project: dict[str, Any]) -> None:
    data = seeded_crossplot_project
    conn = get_db.get_connection()
    # Create formation tops as dataset
    dataset_id = str(uuid.uuid4())
    conn.execute(
        "INSERT INTO datasets (dataset_id, well_id, dataset_name, dataset_type, depth_type, date_loaded, loaded_by) VALUES (?, ?, 'Formation Tops', 'formation_tops', 'MD', CURRENT_TIMESTAMP, ?)",
        [dataset_id, data["well_id"], data["user_id"]],
    )
    dept_curve_id = str(uuid.uuid4())
    conn.execute(
        "INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_type, unit, depth_from, depth_to, point_count, date_loaded, loaded_by) VALUES (?, ?, ?, 'DEPT', 'float', 'm', 100.5, 101.5, 2, CURRENT_TIMESTAMP, ?)",
        [dept_curve_id, dataset_id, data["well_id"], data["user_id"]],
    )
    tops_curve_id = str(uuid.uuid4())
    conn.execute(
        "INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_type, unit, depth_from, depth_to, point_count, date_loaded, loaded_by) VALUES (?, ?, ?, 'TOPS', 'text', 'text', 100.5, 101.5, 2, CURRENT_TIMESTAMP, ?)",
        [tops_curve_id, dataset_id, data["well_id"], data["user_id"]],
    )
    conn.execute("INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) VALUES (?, 100.5, 100.5, 100.5, 100.5, 'm', 0)", [dept_curve_id])
    conn.execute("INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) VALUES (?, 101.5, 101.5, 101.5, 101.5, 'm', 0)", [dept_curve_id])
    conn.execute("INSERT INTO text_curve_data (curve_id, depth, value, quality_flag) VALUES (?, 100.5, 'Brent', 0)", [tops_curve_id])
    conn.execute("INSERT INTO text_curve_data (curve_id, depth, value, quality_flag) VALUES (?, 101.5, 'Statfjord', 0)", [tops_curve_id])

    client = TestClient(app)
    filters = [{
        "filterId": "f5",
        "type": "formation",
        "formationNames": ["Brent"],
        "logic": "AND",
        "enabled": True,
        "inverted": False,
    }]
    response = client.get(
        "/crossplot/data",
        params={
            "well_ids": data["well_id"],
            "x_curve": "NEU",
            "y_curve": "DEN",
            "filters": json.dumps(filters),
        },
    )
    payload = response.json()
    passes = {point["depth"]: point["passes_filters"] for point in payload["points"]}
    assert passes[100.5] is True
    assert passes[100.0] is False


def test_cluster_filter(seeded_crossplot_project: dict[str, Any]) -> None:
    client = TestClient(app)
    data = seeded_crossplot_project
    filters = [{
        "filterId": "f6",
        "type": "cluster",
        "clusterCurveId": data["curve_ids"]["CLUSTER"],
        "clusterIds": [1],
        "logic": "AND",
        "enabled": True,
        "inverted": False,
    }]
    response = client.get(
        "/crossplot/data",
        params={
            "well_ids": data["well_id"],
            "x_curve": "NEU",
            "y_curve": "DEN",
            "filters": json.dumps(filters),
        },
    )
    payload = response.json()
    passing = [point for point in payload["points"] if point["passes_filters"]]
    assert all(point["depth"] in [100.5, 101.0] for point in passing)


def test_linear_trendline_returns_r2_and_equation(seeded_crossplot_project: dict[str, Any]) -> None:
    client = TestClient(app)
    data = seeded_crossplot_project
    response = client.post(
        "/crossplot/trendline/classical",
        json={
            "well_ids": [data["well_id"]],
            "x_curve": data["curve_ids"]["NEU"],
            "y_curve": data["curve_ids"]["DEN"],
            "trendline_type": "linear",
        },
    )
    payload = response.json()
    assert payload["equation_str"]
    assert payload["r2"] is not None


def test_polynomial_degree2(seeded_crossplot_project: dict[str, Any]) -> None:
    client = TestClient(app)
    data = seeded_crossplot_project
    response = client.post(
        "/crossplot/trendline/classical",
        json={
            "well_ids": [data["well_id"]],
            "x_curve": data["curve_ids"]["NEU"],
            "y_curve": data["curve_ids"]["DEN"],
            "trendline_type": "polynomial",
            "degree": 2,
        },
    )
    payload = response.json()
    assert payload["degree"] == 2


def test_power_law_fit(seeded_crossplot_project: dict[str, Any]) -> None:
    client = TestClient(app)
    data = seeded_crossplot_project
    response = client.post(
        "/crossplot/trendline/classical",
        json={
            "well_ids": [data["well_id"]],
            "x_curve": data["curve_ids"]["NEU"],
            "y_curve": data["curve_ids"]["DEN"],
            "trendline_type": "power_law",
        },
    )
    payload = response.json()
    assert len(payload["coefficients"]) == 2


def test_pickett_only_for_rt_phi_axes(seeded_crossplot_project: dict[str, Any]) -> None:
    client = TestClient(app)
    data = seeded_crossplot_project
    response = client.post(
        "/crossplot/trendline/classical",
        json={
            "well_ids": [data["well_id"]],
            "x_curve": data["curve_ids"]["NEU"],
            "y_curve": data["curve_ids"]["RDEP"],
            "trendline_type": "pickett",
        },
    )
    assert response.status_code == 200

    response = client.post(
        "/crossplot/trendline/classical",
        json={
            "well_ids": [data["well_id"]],
            "x_curve": data["curve_ids"]["GR"],
            "y_curve": data["curve_ids"]["DEN"],
            "trendline_type": "pickett",
        },
    )
    assert response.status_code == 400


def test_ml_trendline_random_forest_with_cv(seeded_crossplot_project: dict[str, Any]) -> None:
    client = TestClient(app)
    data = seeded_crossplot_project
    response = client.post(
        "/crossplot/trendline/ml",
        json={
            "well_ids": [data["well_id"]],
            "x_curve": data["curve_ids"]["NEU"],
            "y_curve": data["curve_ids"]["DEN"],
            "filters": [],
            "apply_to": "all",
            "algorithm": "random_forest",
            "hyperparameters": {"n_estimators": 10, "max_depth": 3},
            "cross_validate": True,
            "cv_folds": 3,
            "save_as_workflow_node": False,
        },
    )
    payload = response.json()
    assert len(payload["cv_scores"]) == 3


def test_ml_trendline_saves_workflow_instance(seeded_crossplot_project: dict[str, Any]) -> None:
    client = TestClient(app)
    data = seeded_crossplot_project
    response = client.post(
        "/crossplot/trendline/ml",
        json={
            "well_ids": [data["well_id"]],
            "x_curve": data["curve_ids"]["NEU"],
            "y_curve": data["curve_ids"]["DEN"],
            "filters": [],
            "apply_to": "all",
            "algorithm": "random_forest",
            "hyperparameters": {"n_estimators": 5, "max_depth": 2},
            "cross_validate": False,
            "cv_folds": 2,
            "save_as_workflow_node": True,
        },
    )
    payload = response.json()
    workflow_instance_id = payload["workflow_instance_id"]
    assert workflow_instance_id is not None

    conn = get_db.get_connection()
    row = conn.execute(
        "SELECT workflow_id FROM workflow_instances WHERE workflow_id = ?",
        [workflow_instance_id],
    ).fetchone()
    assert row is not None


def test_gaussian_process_returns_confidence_interval(seeded_crossplot_project: dict[str, Any]) -> None:
    client = TestClient(app)
    data = seeded_crossplot_project
    response = client.post(
        "/crossplot/trendline/ml",
        json={
            "well_ids": [data["well_id"]],
            "x_curve": data["curve_ids"]["NEU"],
            "y_curve": data["curve_ids"]["DEN"],
            "filters": [],
            "apply_to": "all",
            "algorithm": "gaussian_process",
            "hyperparameters": {},
            "cross_validate": False,
            "cv_folds": 2,
            "save_as_workflow_node": False,
        },
    )
    payload = response.json()
    assert payload["ci_upper"] is not None
    assert payload["ci_lower"] is not None


def test_custom_equation_safe_eval(seeded_crossplot_project: dict[str, Any]) -> None:
    client = TestClient(app)
    data = seeded_crossplot_project
    response = client.post(
        "/crossplot/trendline/classical",
        json={
            "well_ids": [data["well_id"]],
            "x_curve": data["curve_ids"]["NEU"],
            "y_curve": data["curve_ids"]["DEN"],
            "trendline_type": "custom",
            "equation": "2.0 * x + 1.0",
        },
    )
    payload = response.json()
    assert len(payload["curve_points"]) == 200


def test_trendline_applied_to_filtered_points_only(seeded_crossplot_project: dict[str, Any]) -> None:
    client = TestClient(app)
    data = seeded_crossplot_project
    filters = [{
        "filterId": "f7",
        "type": "curve_expression",
        "expressionCurveId": data["curve_ids"]["GR"],
        "conditions": [{"operator": "<", "value": 50, "logic": "AND"}],
        "logic": "AND",
        "enabled": True,
        "inverted": False,
    }]
    response = client.post(
        "/crossplot/trendline/classical",
        json={
            "well_ids": [data["well_id"]],
            "x_curve": data["curve_ids"]["NEU"],
            "y_curve": data["curve_ids"]["DEN"],
            "trendline_type": "linear",
            "filters": filters,
            "apply_to": "filtered",
        },
    )
    payload = response.json()
    assert payload["n_points"] < 4


def test_resolve_curve_empty_term(seeded_crossplot_project: dict[str, Any]) -> None:
    client = TestClient(app)
    data = seeded_crossplot_project
    response = client.post(
        "/crossplot/resolve-curve",
        json={"well_ids": [data["well_id"]], "term": ""},
    )
    payload = response.json()
    assert response.status_code == 200
    assert len(payload["matches"]) > 0
    # Should return "Suggested Types" with well_id="all"
    assert payload["matches"][0]["well_name"] == "Suggested Types"
    assert payload["matches"][0]["well_id"] == "all"
    # NEU and DEN are standard mnemonics in the seed, so they should be present
    curve_names = [m["curve_name"] for m in payload["matches"]]
    assert "NEU" in curve_names
    assert "DEN" in curve_names
