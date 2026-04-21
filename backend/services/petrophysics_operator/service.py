from __future__ import annotations

import uuid

from services.petrophysics_operator.discovery import available_targets, requested_wells
from services.petrophysics_operator.models import OperatorFailure, OperatorSummary, VshaleOperatorInput
from services.petrophysics_operator.runner import execute_target


def calculate_vshale(conn, project_id: str, payload: dict) -> OperatorSummary:
    if not project_id:
        raise ValueError("No active project is open.")
    data = VshaleOperatorInput.model_validate(payload)
    requested, resolution_failures = requested_wells(conn, project_id, data.well_names_or_ids)
    targets = available_targets(conn, project_id)
    results = []
    failures = [
        OperatorFailure(well_name=token, error=message)
        for token, message in resolution_failures
    ]
    for well_id, well_name in requested.items():
        target = targets.get(well_id)
        if target is None:
            failures.append(
                OperatorFailure(
                    well_name=well_name,
                    error="Missing GR curve with gamma_ray measurement.",
                )
            )
            continue
        outcome = execute_target(conn, target, data)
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
