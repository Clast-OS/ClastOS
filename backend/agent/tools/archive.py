from __future__ import annotations

from pydantic import BaseModel, Field
from pydantic_ai import RunContext
from pydantic_ai.exceptions import ModelRetry

from agent.deps import AgentDeps
from services.archive_intake import hash_files, recon_status, scan_archive, start_recon, sweep_las_headers, wait_recon_status

from ._common import tool


class StartReconInput(BaseModel):
    root: str
    wells: str = ""


class ReconStatusInput(BaseModel):
    session_id: str


class WaitReconInput(ReconStatusInput):
    timeout_seconds: int = 180


class ScanArchiveInput(BaseModel):
    root: str
    cursor: int = 0
    limit: int = 50
    extensions: list[str] = Field(default_factory=list)


class HashArchiveInput(BaseModel):
    root: str
    rel_paths: list[str]
    sample_threshold_mb: float = 50.0


class SweepLasInput(BaseModel):
    root: str
    rel_paths: list[str]


async def scan_archive_tool(_ctx: RunContext[AgentDeps], params: ScanArchiveInput) -> dict:
    """Page through an external archive folder: extension histogram plus one page of file rows. Follow next_cursor until null."""
    data = params.model_dump() if hasattr(params, "model_dump") else params
    get = data.get if isinstance(data, dict) else lambda key: getattr(data, key)
    try:
        return scan_archive(get("root"), cursor=get("cursor") or 0,
                            limit=get("limit") or 50, extensions=get("extensions") or [])
    except ValueError as exc:
        raise ModelRetry(str(exc)) from exc


async def hash_archive_tool(_ctx: RunContext[AgentDeps], params: HashArchiveInput) -> dict:
    """Hash one batch of archive files (full MD5 under the threshold, head/tail sample above). Results cached in project metadata."""
    data = params.model_dump() if hasattr(params, "model_dump") else params
    get = data.get if isinstance(data, dict) else lambda key: getattr(data, key)
    try:
        return hash_files(get("root"), list(get("rel_paths") or []),
                          sample_threshold_mb=get("sample_threshold_mb") or 50.0)
    except ValueError as exc:
        raise ModelRetry(str(exc)) from exc


async def sweep_las_tool(_ctx: RunContext[AgentDeps], params: SweepLasInput) -> dict:
    """Header-sweep one batch of archive LAS files (max 25): well, depth range, null, units, curve list. Excess paths return as remaining."""
    data = params.model_dump() if hasattr(params, "model_dump") else params
    get = data.get if isinstance(data, dict) else lambda key: getattr(data, key)
    try:
        return sweep_las_headers(get("root"), list(get("rel_paths") or []))
    except ValueError as exc:
        raise ModelRetry(str(exc)) from exc


async def start_recon_tool(_ctx: RunContext[AgentDeps], params: StartReconInput) -> dict:
    """Start a background survey of a huge archive (walk, hash, LAS sweep, per-well summary). Poll get_recon_status until done — never page file rows yourself."""
    data = params.model_dump() if hasattr(params, "model_dump") else params
    get = data.get if isinstance(data, dict) else lambda key: getattr(data, key)
    try:
        return start_recon(get("root"), wells=get("wells") or "")
    except ValueError as exc:
        raise ModelRetry(str(exc)) from exc


async def recon_status_tool(_ctx: RunContext[AgentDeps], params: ReconStatusInput) -> dict:
    """Poll a background archive survey. Returns phase/progress, and the per-well summary once done."""
    data = params.model_dump() if hasattr(params, "model_dump") else params
    get = data.get if isinstance(data, dict) else lambda key: getattr(data, key)
    try:
        return recon_status(get("session_id"))
    except ValueError as exc:
        raise ModelRetry(str(exc)) from exc


async def wait_recon_tool(_ctx: RunContext[AgentDeps], params: WaitReconInput) -> dict:
    """Wait for a background archive survey to finish (one call, no polling loop) and return its per-well summary."""
    data = params.model_dump() if hasattr(params, "model_dump") else params
    get = data.get if isinstance(data, dict) else lambda key: getattr(data, key)
    try:
        return wait_recon_status(get("session_id"), timeout_seconds=get("timeout_seconds") or 180)
    except ValueError as exc:
        raise ModelRetry(str(exc)) from exc


def get_archive_tools() -> list:
    return [
        tool(scan_archive_tool, name="scan_archive"),
        tool(hash_archive_tool, name="hash_archive_files", kind="operator"),
        tool(sweep_las_tool, name="sweep_las_headers", kind="operator"),
        tool(start_recon_tool, name="start_archive_recon", kind="operator"),
        tool(recon_status_tool, name="get_recon_status"),
        tool(wait_recon_tool, name="wait_recon_status", kind="operator"),
    ]
