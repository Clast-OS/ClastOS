from __future__ import annotations

from pathlib import Path

from pydantic import BaseModel, Field
from pydantic_ai import RunContext
from pydantic_ai.exceptions import ModelRetry

from agent.deps import AgentDeps
from services.facies_tops import scan_facies_workbooks
from services.well_inventory import build_well_inventory

from ._common import conn, tool


class ScanFaciesInput(BaseModel):
    root: str = Field(description="Archive folder holding *Facies*.xlsx interpretation workbooks")


class BuildWellInventoryInput(BaseModel):
    source_id: str | None = None
    facies_root: str | None = Field(
        default=None,
        description="Optional archive folder of Facies workbooks to attach as staged intervals",
    )


def _data(params):
    return params.model_dump() if hasattr(params, "model_dump") else params


async def scan_facies_workbooks_tool(_ctx: RunContext[AgentDeps], params: ScanFaciesInput) -> dict:
    """Scan facies/lithology interpretation workbooks into staged per-well intervals.

    Read-only: returns depth-bounded facies intervals (available data, never
    loaded into active tables). These are depositional intervals, not formal
    formation tops.
    """
    data = _data(params)
    root = data["root"]
    if not Path(root).is_dir():
        raise ModelRetry(f"Facies folder was not found: {root}")
    return scan_facies_workbooks(root)


async def build_well_inventory_tool(_ctx: RunContext[AgentDeps], params: BuildWellInventoryInput) -> dict:
    """Build the comprehensive per-well inventory from the persisted catalog.

    Read-only: consolidates identity, data categories, curve/tool coverage,
    core/tops availability, and data-quality gaps per well. Real data wells are
    separated from document-only groups (analysis queue); unattributed files
    are surfaced, never counted as a well.
    """
    data = _data(params)
    facies_by_well = None
    facies_root = data.get("facies_root")
    if facies_root:
        if not Path(facies_root).is_dir():
            raise ModelRetry(f"Facies folder was not found: {facies_root}")
        scan = scan_facies_workbooks(facies_root)
        facies_by_well = {w["well"]: w for w in scan["wells"]}
    return build_well_inventory(conn(), source_id=data.get("source_id"), facies=facies_by_well)


def get_well_inventory_tools() -> list:
    return [
        tool(scan_facies_workbooks_tool, name="scan_facies_workbooks"),
        tool(build_well_inventory_tool, name="build_well_inventory"),
    ]
