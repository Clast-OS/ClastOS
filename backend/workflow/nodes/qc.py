from __future__ import annotations

from typing import Any

from services.workflow_qc import audit_scope
from workflow.defs import NodeDef, PortDef

QC_SKILL = (
    "Audit scoped curves for depth gaps, outliers, missing samples, stale constant values, "
    "and per-well feature coverage. Emits a QC report summary plus a clean_scope copy of the "
    "input scope carrying the well-level split plan (train/blind/excluded wells) and the "
    "per-curve sample mask."
)


def execute_qc_audit(conn, config: dict[str, Any], inputs: dict[str, Any], output_config: dict[str, Any]):
    scope = inputs.get("scope")
    if not isinstance(scope, dict) or not (scope.get("resolved") or []):
        raise ValueError(
            "Connect a Scope node to the QC Audit node's scope input and run the Scope module first."
        )
    summary = audit_scope(conn, scope, config)
    return {"summary": summary, "clean_scope": _clean_scope(scope, summary)}


def _clean_scope(scope: dict[str, Any], summary: dict[str, Any]) -> dict[str, Any]:
    """Filtered copy of the input scope with the split plan embedded in metadata.

    The original scope output is never mutated: downstream Benchmark/Train nodes
    read blindWellIds from split_plan.blind_wells through this port instead of
    copying them by hand, the sample mask rides along as masked_intervals, and
    Train/Benchmark drop split_plan.excluded wells from every fit.
    """
    clean = dict(scope)
    metadata = dict(clean.get("metadata") or {})
    metadata["split_plan"] = summary.get("split_plan") or {}
    metadata["train_limits"] = summary.get("train_limits") or {}
    metadata["qc_feature_coverage"] = summary.get("feature_coverage") or []
    metadata["qc_thresholds"] = summary.get("thresholds") or {}
    clean["metadata"] = metadata
    return clean


QC_AUDIT_NODE = NodeDef(
    type="ml_qc_audit",
    inputs=(PortDef("scope", "scope"),),
    outputs=(PortDef("summary", "run_summary"), PortDef("clean_scope", "scope")),
    default_skill=QC_SKILL,
    execute=execute_qc_audit,
)
