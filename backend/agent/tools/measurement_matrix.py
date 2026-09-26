from __future__ import annotations

from pathlib import Path

from pydantic import BaseModel, Field
from pydantic_ai import RunContext
from pydantic_ai.exceptions import ModelRetry

from agent.deps import AgentDeps
from services.digital_log_inventory import persist_log_semantics, probe_log_structure
from services.inventory_catalog import persist_probe
from services.measurement_matrix import build_measurement_matrix

from ._common import conn, tool

DIGITAL_LOG_EXTS = ("las", "dlis", "lis")


class InventoryDigitalLogsInput(BaseModel):
    source_id: str
    relative_paths: list[str] = Field(default_factory=list, max_length=500)
    limit: int = Field(default=500, ge=1, le=5000)


class BuildMeasurementMatrixInput(BaseModel):
    source_id: str | None = None


def _source_root(connection, source_id: str) -> Path:
    row = connection.execute(
        "SELECT root_path FROM inventory_sources WHERE source_id = ? AND is_active = TRUE",
        [source_id],
    ).fetchone()
    if not row:
        raise ModelRetry("Inventory source was not found in the active project; run reconnaissance first.")
    return Path(row[0])


def _digital_log_assets(connection, source_id: str, relative_paths: list[str], limit: int):
    if relative_paths:
        rows = []
        for rel in relative_paths:
            row = connection.execute(
                "SELECT asset_id, relative_path, extension FROM inventory_assets "
                "WHERE source_id = ? AND relative_path = ? AND is_active = TRUE",
                [source_id, rel],
            ).fetchone()
            if row:
                rows.append(row)
        return rows
    placeholders = ",".join("?" for _ in DIGITAL_LOG_EXTS)
    return connection.execute(
        f"SELECT asset_id, relative_path, extension FROM inventory_assets "
        f"WHERE source_id = ? AND is_active = TRUE AND LOWER(extension) IN ({placeholders}) "
        f"ORDER BY relative_path LIMIT ?",
        [source_id, *DIGITAL_LOG_EXTS, limit],
    ).fetchall()


def _data(params):
    return params.model_dump() if hasattr(params, "model_dump") else params


async def inventory_digital_logs_tool(_ctx: RunContext[AgentDeps], params: InventoryDigitalLogsInput) -> dict:
    """Read LAS/DLIS/LIS structure for a source and persist per-curve semantics.

    Header-only: enumerates every curve (mnemonic, unit, description, depth span,
    frame) from the file itself, then resolves each mnemonic through PWLS. This
    is the deterministic measurement-availability source — no LLM involved.
    """
    data = _data(params)
    connection = conn()
    root = _source_root(connection, data["source_id"])
    assets = _digital_log_assets(connection, data["source_id"], data.get("relative_paths") or [], data.get("limit", 500))
    probed = errors = 0
    curve_rows = 0
    for asset_id, rel_path, _ext in assets:
        probe = probe_log_structure(str(root / rel_path))
        probe["path"] = rel_path
        persist_probe(connection, asset_id, probe)
        if probe.get("status") == "probed":
            probed += 1
            curve_rows += persist_log_semantics(connection, asset_id, probe)
        else:
            errors += 1
    return {
        "status": "complete", "source_id": data["source_id"],
        "assets": len(assets), "probed": probed, "errors": errors,
        "curve_rows": curve_rows,
    }


async def build_measurement_matrix_tool(_ctx: RunContext[AgentDeps], params: BuildMeasurementMatrixInput) -> dict:
    """Return the per-well measurement availability matrix (what can be loaded)."""
    data = _data(params)
    return build_measurement_matrix(conn(), source_id=data.get("source_id"))


def get_measurement_matrix_tools() -> list:
    return [
        tool(inventory_digital_logs_tool, name="inventory_digital_logs", kind="operator"),
        tool(build_measurement_matrix_tool, name="build_measurement_matrix", kind="operator"),
    ]
