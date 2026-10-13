from __future__ import annotations

from typing import Any

from services.workflow_curve_output import save_curve_output
from services.workflow_phit import compute_phit, matrix_curve_name, phit_curve_name
from workflow.defs import NodeDef, PortDef

DEFAULT_SKILL = (
    "Compute total crossplot porosity (PHIT) and apparent matrix density "
    "(RHO_MA_A) from bulk density and neutron logs with the Bateman-Konen "
    "(1977) pseudo-mineral method. Needs a Scope carrying both curves; "
    "density depths are the output backbone and neutron samples pair by "
    "nearest depth within tolerance."
)


def execute(conn, config: dict[str, Any], inputs: dict[str, Any], output_config: dict[str, Any]):
    scope = inputs.get("scope")
    if not isinstance(scope, dict):
        raise ValueError(
            "Connect a Scope node to the PHIT node's scope input and run the Scope module first."
        )
    if not (scope.get("resolved") or []):
        raise ValueError(
            "The Scope resolved no curves for the PHIT node's requirements "
            "('bulk_density' + 'neutron_porosity'). Check the Scope requirements "
            "and dataset filter, then re-run."
        )
    results = compute_phit(conn, scope, config)
    phit_curves = [_persist(conn, result["phit"], config, output_config, phit_curve_name(config)) for result in results]
    matrix_curves = [
        _persist(conn, result["matrix"], config, output_config, matrix_curve_name(config)) for result in results
    ]
    summaries = [result["summary"] for result in results]
    if len(results) == 1:
        return {"result": phit_curves[0], "matrix_density": matrix_curves[0], "summary": summaries[0]}
    return {
        "result": phit_curves,
        "matrix_density": matrix_curves,
        "summary": {"wells": summaries, "total_wells": len(summaries)},
    }


def _persist(conn, curve: dict[str, Any], config: dict[str, Any], output_config: dict[str, Any], base: str):
    if not config.get("writeEnabled", True):
        return curve
    # save_curve_output names the persisted curve from config["curveName"],
    # so forward the per-output base name (PHIT vs matrix) like Predict does.
    return save_curve_output(conn, curve, {**config, "curveName": base}, output_config)["curve_out"]


NODE = NodeDef(
    type="phit",
    inputs=(PortDef("scope", "scope"),),
    outputs=(
        PortDef("result", "curve_float"),
        PortDef("matrix_density", "curve_float"),
        PortDef("summary", "run_summary"),
    ),
    default_skill=DEFAULT_SKILL,
    execute=execute,
)
