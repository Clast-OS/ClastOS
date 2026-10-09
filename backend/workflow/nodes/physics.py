from __future__ import annotations

from typing import Any

from services.workflow_curve_output import save_curve_output
from services.workflow_physics import (
    compute_gardner_prior,
    physics_density_feature,
    physics_target,
)
from workflow.defs import NodeDef, PortDef

PHYSICS_SKILL = (
    "Compute a Gardner sonic baseline from a density curve. Calibrated mode "
    "fits the power law on target-bearing rows; classic mode uses textbook "
    "constants and needs no target. Emits versioned baseline curves plus a "
    "per-well scorecard against measured target where they overlap."
)


def execute_physics(conn, config: dict[str, Any], inputs: dict[str, Any], output_config: dict[str, Any]):
    scope = inputs.get("scope")
    if not isinstance(scope, dict):
        raise ValueError(
            "Connect a Scope node to the physics prior's scope input and run the Scope module first."
        )
    if not (scope.get("resolved") or []):
        # The runner pre-filters scope rows to this node's requirements, so an
        # empty resolved list means the Scope holds none of them — name them.
        wanted = f"'{physics_density_feature(config)}' + '{physics_target(config)}'"
        raise ValueError(
            f"The Scope resolved no curves for the physics prior's requirements ({wanted}). "
            "Check the Scope requirements and dataset filter, then re-run."
        )
    results = compute_gardner_prior(conn, scope, config)
    curves = [_persist(conn, result, config, output_config) for result in results]
    if len(curves) == 1:
        return {"result": curves[0], "summary": results[0]["summary"]}
    return {
        "result": curves,
        "summary": {"wells": [result["summary"] for result in results], "total_wells": len(results)},
    }


def _persist(conn, curve: dict[str, Any], config: dict[str, Any], output_config: dict[str, Any]):
    if not config.get("writeEnabled", True):
        return curve
    # save_curve_output names the persisted curve from config, so forward the
    # computed name (Predict does the same); otherwise everything lands as Vsh_GR.
    base = str(curve.get("curve_name") or "DT_GARDNER")
    return save_curve_output(conn, curve, {**config, "curveName": base}, output_config)["curve_out"]


PHYSICS_PRIOR_NODE = NodeDef(
    type="physics_prior",
    inputs=(PortDef("scope", "scope"),),
    outputs=(PortDef("result", "curve_float"), PortDef("summary", "run_summary")),
    default_skill=PHYSICS_SKILL,
    execute=execute_physics,
)
