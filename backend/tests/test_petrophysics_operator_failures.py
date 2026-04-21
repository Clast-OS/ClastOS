import uuid

from database.connection import get_db
from database.connection_project import get_active_project
from services.petrophysics_operator import calculate_vshale
from tests.workflow_fixtures import workflow_client  # noqa: F401


def _run(payload: dict):
    return calculate_vshale(
        get_db.get_connection(),
        get_active_project()["project_id"],
        payload,
    )


def test_calculate_vshale_returns_no_data_without_gamma_ray(workflow_client):
    conn = get_db.get_connection()
    user_id = conn.execute("SELECT user_id FROM users LIMIT 1").fetchone()[0]
    project_id = get_active_project()["project_id"]
    empty_well = str(uuid.uuid4())
    conn.execute(
        "INSERT INTO wells (well_id, project_id, well_name, field, loaded_by) "
        "VALUES (?, ?, 'NO-GR', 'ORITO', ?)",
        [empty_well, project_id, user_id],
    )
    summary = _run({"gr_min": 10, "gr_max": 100, "well_ids": [empty_well]})
    assert summary.status == "no_data"
    assert summary.wells_processed == 0
    assert summary.failures[0].well_name == "NO-GR"


def test_calculate_vshale_reports_missing_gr_for_explicit_wells(workflow_client):
    conn = get_db.get_connection()
    user_id = conn.execute("SELECT user_id FROM users LIMIT 1").fetchone()[0]
    project_id = get_active_project()["project_id"]
    extra_well = str(uuid.uuid4())
    conn.execute(
        "INSERT INTO wells (well_id, project_id, well_name, field, loaded_by) "
        "VALUES (?, ?, 'C-1', 'ORITO', ?)",
        [extra_well, project_id, user_id],
    )
    seeded = workflow_client.get("/projects/wells").json()["wells"][0]["well_id"]
    summary = _run({"gr_min": 10, "gr_max": 100, "well_ids": [seeded, extra_well]})
    assert summary.status == "partial_failure"
    assert summary.wells_processed == 1
    assert summary.failures[0].well_name == "C-1"
