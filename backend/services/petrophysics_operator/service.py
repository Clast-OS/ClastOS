from __future__ import annotations

import os
import uuid
from contextlib import closing

from database.connection_project import get_active_project
from database.project_db_connect import open_project_database
from services.petrophysics_operator.discovery import available_targets, requested_wells
from services.petrophysics_operator.models import OperatorFailure, OperatorSummary, VshaleOperatorInput
from services.petrophysics_operator.runner import execute_target


def _project_connection():
    project_path = get_active_project().get("project_path")
    if not project_path:
        raise ValueError("No active project is open.")
    return closing(open_project_database(os.path.join(project_path, "project.duckdb")))


def calculate_vshale(project_id: str, payload: dict) -> OperatorSummary:
    if not project_id:
        raise ValueError("No active project is open.")
    data = VshaleOperatorInput.model_validate(payload)
    with _project_connection() as conn:
        requested, resolution_failures = requested_wells(conn, project_id, data.well_names_or_ids)
        targets = available_targets(conn, project_id)
    failures = [OperatorFailure(well_name=token, error=message) for token, message in resolution_failures]
    results = []
    for well_id, well_name in requested.items():
        target = targets.get(well_id)
        if target is None:
            failures.append(OperatorFailure(well_name=well_name, error="Missing GR curve with gamma_ray measurement."))
            continue
        try:
            with _project_connection() as conn:
                outcome = execute_target(conn, target, data)
        except Exception as exc:
            failures.append(OperatorFailure(well_name=well_name, error=str(exc)))
            continue
        (failures if isinstance(outcome, OperatorFailure) else results).append(outcome)
    return OperatorSummary(
        run_id=str(uuid.uuid4()),
        status=_status(results, failures),
        wells_processed=len(results),
        curves_created=len(results),
        results=results,
        failures=failures,
    )


def _status(results: list, failures: list) -> str:
    if not results:
        return "no_data"
    return "partial_failure" if failures else "success"
