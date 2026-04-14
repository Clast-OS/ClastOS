from __future__ import annotations

from workflow.defs import NodeDef, PortDef
from services.workflow_scope import resolve_scope

DEFAULT_SKILL = "Resolve wells, datasets, and gamma-ray input curves from project scope."


def execute(conn, config, _inputs, _output_config):
    wells = resolve_scope(conn, config.get("query") or {})
    return {"wells": wells, "scope": wells[0] if len(wells) == 1 else None}


NODE = NodeDef(
    type="scope",
    inputs=(),
    outputs=(PortDef("wells", "scope_list"), PortDef("scope", "scope")),
    default_skill=DEFAULT_SKILL,
    execute=execute,
)
