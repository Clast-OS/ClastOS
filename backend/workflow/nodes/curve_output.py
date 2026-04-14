from __future__ import annotations

from workflow.defs import NodeDef, PortDef
from services.workflow_curve_output import save_curve_output

DEFAULT_SKILL = "Persist computed curves to the project when writing is enabled."


def execute(conn, config, inputs, output_config):
    return save_curve_output(conn, inputs["curve"], config, output_config)


NODE = NodeDef(
    type="curve_output",
    inputs=(PortDef("curve", "curve_float"),),
    outputs=(PortDef("curve_out", "curve_float"),),
    default_skill=DEFAULT_SKILL,
    execute=execute,
)
