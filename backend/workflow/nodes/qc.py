from __future__ import annotations

from typing import Any

from services.workflow_qc import audit_scope
from workflow.defs import NodeDef, PortDef

QC_SKILL = (
    "Audit scoped curves for depth gaps, outliers, missing samples, stale constant values, "
    "and per-well feature coverage. Emits a QC report summary; findings warn, they never mutate data."
)


def execute_qc_audit(conn, config: dict[str, Any], inputs: dict[str, Any], output_config: dict[str, Any]):
    scope = inputs.get("scope")
    if not isinstance(scope, dict) or not (scope.get("resolved") or []):
        raise ValueError(
            "Connect a Scope node to the QC Audit node's scope input and run the Scope module first."
        )
    return {"summary": audit_scope(conn, scope, config)}


QC_AUDIT_NODE = NodeDef(
    type="ml_qc_audit",
    inputs=(PortDef("scope", "scope"),),
    outputs=(PortDef("summary", "run_summary"),),
    default_skill=QC_SKILL,
    execute=execute_qc_audit,
)
