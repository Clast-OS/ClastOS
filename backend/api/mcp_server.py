"""ClastOS MCP server: read-only project access for external agent workspaces.

The in-app chat panel stays the primary surface. This module exposes a Model
Context Protocol endpoint (mounted at ``/mcp`` in ``main.py``) so off-the-shelf
harnesses such as the Pi CLI can read live project data plus the renderer's
passive canvas snapshot, without duplicating domain logic in another language.

Rules inherited from the rest of the backend:

- Read-only. Every tool carries ``readOnlyHint``; writes stay in the app panel
  behind its approval cards.
- Project scoping goes through ``backend/ontology/`` (``resolve_project_id``).
  No unscoped reads.
- Failures are plain-English ``{"error": ...}`` JSON strings. Raw tracebacks never
  reach the model.
"""
from __future__ import annotations

import json
import logging
import time
from typing import Any

from mcp.server.fastmcp import FastMCP
from mcp.server.transport_security import TransportSecuritySettings
from mcp.types import ToolAnnotations
from pydantic import BaseModel

from database.connection import get_db
from database.connection_project import get_active_project
from ontology import service as ontology
from ontology import views as ontology_views
from services import proposals as proposal_service
from services.agent_context import agent_context_service

logger = logging.getLogger(__name__)

READ_ONLY = ToolAnnotations(
    readOnlyHint=True,
    destructiveHint=False,
    idempotentHint=True,
    openWorldHint=False,
)

# Creating a pending proposal writes a queue record but changes no project
# data: the change itself still waits for a human decision in the app.
PROPOSE = ToolAnnotations(
    readOnlyHint=False,
    destructiveHint=False,
    idempotentHint=False,
    openWorldHint=False,
)


class ProposedZone(BaseModel):
    """One proposed zone interval, depths in the project's unit system."""

    name: str
    top_md: float
    base_md: float


def _mcp_settings() -> dict[str, Any]:
    # Mounted at /mcp in main.py, so the sub-app serves its route at root.
    # Loopback single-user server: no session affinity, plain JSON responses
    # (this also keeps the stdio bridge a trivial relay). Ports are
    # wildcarded because Electron picks a free port on every launch.
    return {
        "streamable_http_path": "/",
        "stateless_http": True,
        "json_response": True,
        "transport_security": TransportSecuritySettings(
            allowed_hosts=[
                "127.0.0.1",
                "127.0.0.1:*",
                "localhost",
                "localhost:*",
            ],
        ),
    }


def build_mcp_server() -> FastMCP:
    """Fresh FastMCP with the ClastOS tools registered.

    Built per app-lifespan entry (not once at import) because the streamable
    session manager runs exactly once per instance, and TestClient-based tests
    plus dev reloads enter the lifespan repeatedly in one process. The tool
    functions below stay plain so every build registers the same set.
    """
    server = FastMCP("clastos", **_mcp_settings())
    # structured_output=False: tools return plain JSON text. (Without it the
    # SDK advertises an output schema that standard clients reject the
    # {"result": ...} wrapper against.)
    register = server.tool(annotations=READ_ONLY, structured_output=False)
    for tool_fn in (
        get_open_project,
        get_canvas_context,
        list_wells,
        search_objects,
        get_object_details,
        list_links,
        check_proposal,
    ):
        register(tool_fn)
    server.tool(annotations=PROPOSE, structured_output=False)(propose_change)
    return server


def build_mcp_http_app():
    """Fresh mountable Starlette sub-app for one lifespan entry."""
    return build_mcp_server().streamable_http_app()


def _conn():
    """Project connection, or a plain-English error when no project is open."""
    if not get_active_project().get("project_id"):
        raise ValueError("No project is open in ClastOS. Open a project first.")
    return get_db.get_connection()


def _project_id(explicit: str | None) -> str:
    return ontology.resolve_project_id(_conn(), explicit)


def _failed(action: str, exc: Exception) -> str:
    if isinstance(exc, ValueError):
        return json.dumps({"error": str(exc)})
    logger.exception("MCP %s failed", action)
    return json.dumps({"error": f"That {action} failed. Try again."})


def get_open_project() -> str:
    """Which ClastOS project is open right now. Always answer the user with
    the display/project_name value, never the raw project_id."""
    try:
        active = get_active_project()
        if not active.get("project_id"):
            return json.dumps({"error": "No project is open in ClastOS. Open a project first."})
        conn = get_db.get_connection()
        unit = conn.execute(
            "SELECT unit_system FROM projects WHERE project_id = ?",
            [active["project_id"]],
        ).fetchone()
        name = active.get("project_name") or "Unnamed project"
        unit_system = unit[0] if unit and unit[0] else None
        display = f"{name} ({unit_system})" if unit_system else name
        return json.dumps({
            "display": display,
            "project_name": name,
            "unit_system": unit_system,
            "project_id": active["project_id"],
        })
    except Exception as exc:  # noqa: BLE001 - translated below
        return _failed("project lookup", exc)


def get_canvas_context(project_id: str | None = None) -> str:
    """What the user is looking at in ClastOS: selected well/curve, viewport
    depth range, visible curves with track scales, crossplot/histogram state.

    This is the same passive snapshot the in-app panel receives. It is absent
    when the app is closed or no project view is open.
    """
    try:
        snapshot = agent_context_service.get_for_project(project_id)
        if snapshot is None:
            return json.dumps({
                "error": "No live canvas context. The ClastOS app must be open with a project view."
            })
        return snapshot.model_dump_json()
    except Exception as exc:  # noqa: BLE001 - translated below
        return _failed("context lookup", exc)


def list_wells(project_id: str | None = None, limit: int = 20) -> str:
    """Wells in the open project with curve counts and depth ranges."""
    try:
        pid = _project_id(project_id)
        wells = ontology_views.inventory_wells(_conn(), pid)[: max(limit, 0)]
        trimmed = [
            {
                "well_id": w["well_id"],
                "well_name": w["well_name"],
                "curve_count": w["curve_count"],
                "depth_from": w["depth_from"],
                "depth_to": w["depth_to"],
                "unit_system": w["unit_system"],
                "datasets": [
                    {
                        "dataset_id": d.get("id"),
                        "dataset_name": d.get("name"),
                        "curves": [
                            {
                                "curve_id": c.get("curve_id"),
                                "curve_name": c.get("name"),
                            }
                            for c in d.get("curves", [])
                        ],
                    }
                    for d in w.get("datasets", [])
                    if "curves" in d  # zonations ride along in the tree; skip them
                ],
            }
            for w in wells
        ]
        return json.dumps({"project_id": pid, "wells": trimmed})
    except Exception as exc:  # noqa: BLE001 - translated below
        return _failed("well listing", exc)


def search_objects(
    object_type: str, query: str, project_id: str | None = None, limit: int = 20
) -> str:
    """Case-insensitive name search over wells, datasets, curves,
    formation_tops, zone_datasets, vault_files, or workflows."""
    try:
        pid = _project_id(project_id)
        found = ontology.search_objects(_conn(), pid, object_type, query, limit)
        return json.dumps({"project_id": pid, "results": [dict(item) for item in found]})
    except Exception as exc:  # noqa: BLE001 - translated below
        return _failed("object search", exc)


def get_object_details(
    object_type: str, object_id: str, project_id: str | None = None
) -> str:
    """Full detail record for one object (well, dataset, curve, top, zone set,
    vault file, workflow, or project) by id."""
    try:
        pid = _project_id(project_id)
        obj = ontology.get_object(_conn(), pid, object_type, object_id)
        if obj is None:
            return json.dumps({"error": f"No {object_type} found with that id."})
        return json.dumps({"project_id": pid, "object": dict(obj)})
    except Exception as exc:  # noqa: BLE001 - translated below
        return _failed("object lookup", exc)


def list_links(
    object_type: str, object_id: str, project_id: str | None = None
) -> str:
    """Outbound links for one object: a well's datasets/tops/zones, a
    dataset's curves, or a curve's lineage."""
    try:
        pid = _project_id(project_id)
        links = ontology.list_links(_conn(), pid, object_type, object_id)
        return json.dumps({"project_id": pid, "links": [dict(link) for link in links]})
    except Exception as exc:  # noqa: BLE001 - translated below
        return _failed("link listing", exc)


def propose_change(
    kind: str,
    well_id: str,
    title: str,
    zones: list[ProposedZone] | None = None,
    detail: str = "",
    dataset_name: str | None = None,
    project_id: str | None = None,
) -> str:
    """Propose a change for the user to accept, modify, or reject in place on
    the canvas. Only 'zones' is supported: named intervals for one well, drawn
    in purple until decided. Nothing changes until the user accepts."""
    try:
        if kind not in ("zones",):
            return json.dumps({"error": "Unsupported proposal kind. Choose one of: zones."})
        if not zones:
            return json.dumps({"error": "A zones proposal needs at least one zone."})
        with get_db.locked_connection() as conn:
            if not get_active_project().get("project_id"):
                return json.dumps({"error": "No project is open in ClastOS. Open a project first."})
            proposal = proposal_service.create_proposal(
                conn,
                well_id=well_id,
                kind=kind,
                title=title,
                detail=detail,
                payload={
                    "dataset_name": dataset_name,
                    "zones": [zone.model_dump() for zone in zones],
                },
                source="mcp",
                project_id=project_id,
            )
        return json.dumps({
            "proposal_id": proposal["proposal_id"],
            "status": proposal["status"],
            "well_id": proposal["well_id"],
            "zone_count": len(proposal["payload"]["zones"]),
            "hint": "The user decides in the app. Poll check_proposal for the verdict.",
        })
    except Exception as exc:  # noqa: BLE001 - translated below
        return _failed("proposal", exc)


def check_proposal(proposal_id: str, timeout_s: float = 50) -> str:
    """Wait for the verdict on a proposal: accepted (with the applied dataset
    id), rejected, or still pending when the timeout lapses."""
    try:
        deadline = time.monotonic() + max(1.0, min(float(timeout_s or 0), 55.0))
        result: dict[str, Any] = {}
        while True:
            with get_db.locked_connection() as conn:
                try:
                    result = proposal_service.get_proposal(conn, proposal_id)
                except KeyError:
                    return json.dumps({"error": f"No proposal found with id {proposal_id}."})
            if result["status"] != "pending":
                break
            if time.monotonic() >= deadline:
                return json.dumps({
                    "proposal_id": proposal_id,
                    "status": "pending",
                    "timed_out": True,
                    "hint": "Still waiting for the user. Call check_proposal again.",
                })
            time.sleep(1.0)
        return json.dumps({
            "proposal_id": proposal_id,
            "status": result["status"],
            "decision_note": result["decision_note"],
            "applied_dataset_id": result["applied_dataset_id"],
        })
    except Exception as exc:  # noqa: BLE001 - translated below
        return _failed("proposal check", exc)
