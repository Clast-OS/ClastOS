from __future__ import annotations

from typing import Any

from services.workflow_benchmark import run_benchmark
from workflow.defs import NodeDef, PortDef

BENCHMARK_SKILL = (
    "Score candidate regressor algorithms with whole-well leave-one-well-out cross-validation "
    "over the scoped features and target. Rankings are computed exclusively over the QC split "
    "plan's train wells. Emits a ranked RMSE/R2 comparison so the Train node can inherit the "
    "winner automatically."
)


def execute_benchmark(conn, config: dict[str, Any], inputs: dict[str, Any], output_config: dict[str, Any]):
    scope = inputs.get("scope")
    if not isinstance(scope, dict) or not (scope.get("resolved") or []):
        raise ValueError(
            "Connect a Scope (or QC Audit clean_scope) to the Model Benchmark node's scope input "
            "and run the upstream module first."
        )
    return {"summary": run_benchmark(conn, scope, config)}


BENCHMARK_NODE = NodeDef(
    type="ml_model_benchmark",
    inputs=(PortDef("scope", "scope"),),
    outputs=(PortDef("summary", "run_summary"),),
    default_skill=BENCHMARK_SKILL,
    execute=execute_benchmark,
)
