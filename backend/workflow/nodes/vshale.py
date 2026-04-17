from __future__ import annotations

from workflow.defs import NodeDef, PortDef
from services.workflow_vshale import compute_vshale

DEFAULT_SKILL = "Compute Vshale from a GR-family curve using the selected method."


def execute(conn, config, inputs, _output_config):
    results = compute_vshale(conn, inputs["scope"], config)
    if len(results) == 1:
        return {"result": results[0], "summary": results[0]["summary"]}
    return {
        "result": results,
        "summary": {"wells": [r["summary"] for r in results], "total_wells": len(results)},
    }


NODE = NodeDef(
    type="vshale",
    inputs=(PortDef("scope", "scope"),),
    outputs=(PortDef("result", "curve_float"), PortDef("summary", "run_summary")),
    default_skill=DEFAULT_SKILL,
    execute=execute,
)
