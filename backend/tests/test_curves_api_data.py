"""Tests for curve data endpoint: /curve-data/{id}."""


def test_get_curve_data(curves_client, seeded_curves_project):
    response = curves_client.get(f"/curve-data/{seeded_curves_project['gr_curve_id']}")
    assert response.status_code == 200
    data = response.json()
    assert data["curve_name"] == "GR"
    assert data["point_count"] == 10
    assert data["depth"][0] == 100.0
    assert data["value"][0] == 10.0
    assert data["value"][2] is None
    assert data["quality_flags"][2] == 3
    assert data["null_count"] == 2
    assert data["sampled"] is False


def test_get_curve_data_with_depth_range(curves_client, seeded_curves_project):
    response = curves_client.get(
        f"/curve-data/{seeded_curves_project['gr_curve_id']}",
        params={"depth_from": 101.0, "depth_to": 103.0},
    )
    assert response.status_code == 200
    data = response.json()
    assert data["depth_from"] == 101.0
    assert data["depth_to"] == 103.0
    assert data["depth"] == [101.0, 101.5, 102.0, 102.5, 103.0]
    assert data["value"] == [None, 25.0, 95.0, 15.0, 80.0]


def test_get_curve_data_downsampling(curves_client, seeded_curves_project):
    response = curves_client.get(
        f"/curve-data/{seeded_curves_project['gr_curve_id']}",
        params={"max_points": 4},
    )
    assert response.status_code == 200
    data = response.json()
    assert data["sampled"] is True
    assert len(data["depth"]) <= 4
    assert len(data["value"]) == len(data["depth"])
    assert data["sample_ratio"] >= 2.0
    assert 95.0 in [value for value in data["value"] if value is not None]
    assert 10.0 in [value for value in data["value"] if value is not None]
