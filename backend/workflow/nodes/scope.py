from __future__ import annotations

from services.workflow_scope import resolve_scope
from services.workflow_scope_oracle_selection import (
    config_requirements,
    resolve_oracle_scope,
    resolve_selection_scope,
    scope_wells,
)
from workflow.defs import NodeDef, PortDef

DEFAULT_SKILL = "Resolve wells, datasets, and gamma-ray input curves from project scope."


def execute(conn, config, _inputs, _output_config):
    selection = config.get("selection")
    requirements = config_requirements(config)

    if selection and requirements:
        contract = resolve_oracle_scope(conn, selection, requirements)
        wells = scope_wells(contract["resolved"])
        return {"wells": wells, "scope": contract}

    if selection:
        # Whole-database scope: connected but requirement-less (agnostic
        # downstream like QC Audit). Pass whatever the selection holds.
        contract = resolve_selection_scope(conn, selection)
        wells = scope_wells(contract["resolved"])
        return {"wells": wells, "scope": contract}

    # Legacy fallback: old query-based config
    wells = resolve_scope(conn, config.get("query") or {})
    return {"wells": wells, "scope": wells[0] if len(wells) == 1 else None}


NODE = NodeDef(
    type="scope",
    inputs=(),
    outputs=(PortDef("wells", "scope_list"), PortDef("scope", "scope")),
    default_skill=DEFAULT_SKILL,
    execute=execute,
)
