import uuid

from pydantic_ai import RunContext
from pydantic_ai.exceptions import ModelRetry

from agent.deps import AgentDeps
from api.import_commit import ImportCommitRequest, commit_import as commit_import_api
from api.loading_commit import CommitRequest, commit_load
from fastapi import HTTPException
from services.las_parser_service import parse_las_file
from vault.vault import get_file_path

from ._common import active_project, audit, conn, tool
from .schemas import AnalyzeLasInput, CommitLogInput, ImportCommitInput


def _vault_file_type(identifier: str) -> str | None:
    try:
        row = conn().execute(
            "SELECT file_type FROM vault_files WHERE file_id = ? OR file_path = ?",
            [identifier, identifier],
        ).fetchone()
    except Exception:
        return None
    return row[0] if row else None


def _dlis_refusal(vault_file_path: str) -> dict:
    return {
        "status": "dlis_inventoried_not_parsed",
        "vault_file_path": vault_file_path,
        "guidance": (
            "This is a DLIS file — analyze_las handles LAS only. Scope holdings "
            "with inventory_dlis_holdings, then preview the frame with "
            "analyze_dlis (pick logical file and frame), then resolve_columns "
            "and commit_import like LAS."
        ),
    }


async def analyze_las(_ctx: RunContext[AgentDeps], params: AnalyzeLasInput) -> dict:
    identifier = params.vault_file_path
    file_type = _vault_file_type(identifier)
    lowered = identifier.lower()
    if (file_type or "").lower() == "dlis" or lowered.endswith(".dlis") or lowered.endswith(".lis"):
        return _dlis_refusal(identifier)
    project_path = active_project().get("project_path", "")
    full_path = get_file_path(project_path, identifier)
    if full_path.lower().endswith((".dlis", ".lis")):
        return _dlis_refusal(identifier)
    result = parse_las_file(full_path, preview_only=True)
    return {"job_id": str(uuid.uuid4()), "parser_result": result, "vault_file_path": identifier}


async def commit_import(_ctx: RunContext[AgentDeps], params: ImportCommitInput) -> dict:
    result = commit_import_api(ImportCommitRequest.model_validate(params.model_dump()))
    audit(conn(), "import", "dataset", "", params.file_name, f"Agent committed import: {params.file_name}")
    return result


async def commit_log(_ctx: RunContext[AgentDeps], params: CommitLogInput) -> dict:
    """Commit one vault LAS/DLIS file as log curves (DLIS uses the chosen logical file/frame)."""
    data = params.model_dump() if hasattr(params, "model_dump") else params
    get = data.get if isinstance(data, dict) else lambda key: getattr(data, key)
    try:
        result = commit_load(CommitRequest(
            vault_file_path=get("vault_file_path"),
            filename=get("file_name"),
            logical_file_index=get("logical_file_index") or 0,
            frame_name=get("frame_name"),
        ))
    except HTTPException as exc:
        detail = exc.detail if isinstance(exc.detail, str) else "Log commit failed."
        raise ModelRetry(detail) from exc
    audit(conn(), "import", "dataset", "", get("file_name"), f"Agent committed log file: {get('file_name')}")
    return result


def get_import_tools() -> list:
    return [tool(analyze_las), tool(commit_import, kind="write", requires_approval=True),
            tool(commit_log, kind="write", requires_approval=True)]
