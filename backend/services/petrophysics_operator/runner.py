from __future__ import annotations

from services.petrophysics_operator.models import OperatorFailure, VshaleOperatorInput, VshaleWellResult
from services.petrophysics_operator.specs import build_vshale_spec
from workflow import run_workflow


def execute_target(conn, target: dict, data: VshaleOperatorInput) -> VshaleWellResult | OperatorFailure:
    output_exists = conn.execute(
        "SELECT 1 FROM datasets WHERE well_id = ? AND dataset_name = ? AND is_active = TRUE",
        [target["well_id"], data.output_dataset],
    ).fetchone() is not None
    record = run_workflow(conn, build_vshale_spec(target, data, output_exists))
    if record.status != "done":
        return OperatorFailure(well_name=target["well_name"], error=_record_error(record))
    summary = record.nodes[-1].outputs["summary"]
    return VshaleWellResult(
        well_name=target["well_name"],
        dataset_name=data.output_dataset,
        method=summary["method"],
        gr_min_used=summary["gr_min_used"],
        gr_max_used=summary["gr_max_used"],
        point_count=summary["point_count"],
    )


def _record_error(record) -> str:
    for node in reversed(record.nodes):
        if node.error:
            return node.error.get("message", "Workflow run failed.")
    return "Workflow run failed."
