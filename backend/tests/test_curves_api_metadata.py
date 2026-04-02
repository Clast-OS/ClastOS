"""Tests for curve metadata endpoints: /curves, /wells/{id}/depth-range."""


def test_get_curves_for_well(curves_client, seeded_curves_project):
    response = curves_client.get("/curves", params={"well_id": seeded_curves_project["well_id"]})
    assert response.status_code == 200
    data = response.json()
    assert len(data) == 2
    assert data[0]["curve_name"] == "GR"
    assert data[0]["dataset_name"] == "15-9-19_SR_COMP.LAS"
    assert data[0]["depth_type"] == "MD"


def test_get_well_depth_range(curves_client, seeded_curves_project):
    response = curves_client.get(f"/wells/{seeded_curves_project['well_id']}/depth-range")
    assert response.status_code == 200
    data = response.json()
    assert data["well_name"] == "15/9-19"
    assert data["depth_from"] == 100.0
    assert data["depth_to"] == 104.5
    assert data["unit_system"] == "M"
    assert data["primary_curve_count"] == 2
