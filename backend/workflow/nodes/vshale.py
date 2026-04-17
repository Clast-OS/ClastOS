from __future__ import annotations

from workflow.defs import NodeDef, PortDef
from services.workflow_curve_output import save_curve_output
from services.workflow_vshale import compute_vshale

DEFAULT_SKILL = "Compute Vshale from a GR-family curve using the selected method."


def execute(conn, config, inputs, output_config):
    results = compute_vshale(conn, inputs["scope"], config)
    curves = [_curve_output(conn, result, config, output_config) for result in results]
    if len(curves) == 1:
        return {"result": curves[0], "summary": results[0]["summary"]}
    return {
        "result": curves,
        "summary": {"wells": [r["summary"] for r in results], "total_wells": len(results)},
    }


def _curve_output(conn, result, config, output_config):
    if not config.get("writeEnabled", True):
        return result
    return save_curve_output(conn, result, config, output_config)["curve_out"]


NODE = NodeDef(
    type="vshale",
    inputs=(PortDef("scope", "scope"),),
    outputs=(PortDef("result", "curve_float"), PortDef("summary", "run_summary")),
    default_skill=DEFAULT_SKILL,
    execute=execute,
)
