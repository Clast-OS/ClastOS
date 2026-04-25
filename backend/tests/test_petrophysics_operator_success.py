from database.connection_project import get_active_project
from services.petrophysics_operator import calculate_vshale
from tests.workflow_fixtures import workflow_client  # noqa: F401


def _run(payload: dict):
    return calculate_vshale(get_active_project()["project_id"], payload)


def test_calculate_vshale_single_well_success(workflow_client):
    well = workflow_client.get("/projects/wells").json()["wells"][0]
    summary = _run({"gr_min": 10, "gr_max": 100, "well_ids": [well["well_id"]]})
    assert summary.status == "success"
    assert summary.wells_processed == 1
    assert summary.curves_created == 1
    assert summary.results[0].well_name == well["well_name"]
    assert summary.results[0].dataset_name == "Vsh_Results"
    wells = workflow_client.get("/projects/wells").json()["wells"]
    saved = next(ds for ds in wells[0]["datasets"] if ds["name"] == "Vsh_Results")
    assert any(curve["name"] == "Vsh_GR" for curve in saved["curves"])


def test_calculate_vshale_single_well_name_success(workflow_client):
    well = workflow_client.get("/projects/wells").json()["wells"][0]
    summary = _run({"gr_min": 10, "gr_max": 100, "well_name": well["well_name"]})
    assert summary.status == "success"
    assert summary.wells_processed == 1
    assert summary.results[0].well_name == well["well_name"]


def test_calculate_vshale_all_wells_success(workflow_client):
    summary = _run({"gr_min": 10, "gr_max": 100, "well_ids": ["all"]})
    assert summary.status == "success"
    assert summary.wells_processed == 2
    assert summary.curves_created == 2
    assert len(summary.results) == 2
    assert summary.failures == []
