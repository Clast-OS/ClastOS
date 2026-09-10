from typing import Literal

from pydantic import BaseModel, Field, field_validator
from pydantic_ai import RunContext
from pydantic_ai.exceptions import ModelRetry

from agent.deps import AgentDeps
from services.agent_canvas_plot import add_curve_to_canvas as plot_curve
from services.agent_context import agent_context_service

from .context_guard import require
from ._common import audit, conn, tool


class AddCurveToCanvasInput(BaseModel):
    curve_name: str | None = Field(default=None, description="Curve mnemonic/name, for example GR.")
    measurement: str | None = Field(default=None, description="Measurement code, for example gamma_ray.")
    dataset_name: str | None = Field(default=None, description="Dataset name to restrict lookup, for example Raw LAS.")
    canvas_id: str | None = None
    well_id: str | None = None
    reference_curve: str | None = Field(default=None, description="Existing curve to place next to, for example SP.")
    reference_measurement: str | None = Field(default=None, description="Measurement already plotted to place beside.")
    placement: Literal["left", "right", "same_track"] = "right"

    @field_validator("curve_name", "measurement", "dataset_name", "canvas_id", "well_id", "reference_curve", "reference_measurement", mode="before")
    @classmethod
    def _blank(cls, value):
        return None if isinstance(value, str) and not value.strip() else value


async def add_curve_to_canvas(ctx: RunContext[AgentDeps], params: AddCurveToCanvasInput) -> dict:
    if not params.curve_name and not params.measurement:
        raise ModelRetry("Provide either curve_name or measurement.")
    snapshot = agent_context_service.get_for_project(ctx.deps.project_id)
    active = snapshot.active_hierarchy if snapshot else None
    viewport = snapshot.viewport_state if snapshot else None
    canvas_id = params.canvas_id or ctx.deps.current_canvas_id
    canvas_id = canvas_id or (active.canvas_id if active else None)
    canvas_id = canvas_id or (viewport.active_canvas_id if viewport else None)
    well_id = params.well_id or ctx.deps.current_well_id
    well_id = well_id or (active.well_id if active else None)
    try:
        result = plot_curve(
            ctx.deps.project_id or "", canvas_id, well_id, params.curve_name,
            params.measurement, params.reference_curve, params.reference_measurement,
            params.placement, params.dataset_name,
        )
    except ValueError as exc:
        raise ModelRetry(str(exc)) from exc
    audit(conn(), "update", "canvas", result["canvas_id"], result["name"], f"Agent added {result['curve']['curve_name']} to canvas '{result['name']}'")
    return {
        **result,
        "ui_action": True,
        "action": "reload_canvases",
        "params": {"canvas_id": result["canvas_id"], "well_id": result["curve"]["well_id"]},
    }


def get_canvas_plot_tools() -> list:
    return [tool(
        add_curve_to_canvas,
        kind="write",
        requires_approval=True,
        required_context=[
            require("active well", "param:well_id", "deps:current_well_id", "ctx:active_hierarchy.well_id"),
            require("active canvas", "param:canvas_id", "deps:current_canvas_id", "ctx:active_hierarchy.canvas_id", "ctx:viewport_state.active_canvas_id"),
        ],
    )]
