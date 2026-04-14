from __future__ import annotations

from workflow.defs import NodeDef, PortDef
from services.workflow_vshale import compute_vshale

DEFAULT_SKILL = "Compute Vshale from a GR-family curve using the selected method."


def execute(conn, config, inputs, _output_config):
    result = compute_vshale(conn, inputs["scope"], config)
    return {"result": result, "summary": result["summary"]}


NODE = NodeDef(
    type="vshale",
    inputs=(PortDef("scope", "scope"),),
    outputs=(PortDef("result", "curve_float"), PortDef("summary", "run_summary")),
    default_skill=DEFAULT_SKILL,
    execute=execute,
)
