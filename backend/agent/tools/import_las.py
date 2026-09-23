import uuid
from pathlib import Path

from pydantic_ai import RunContext
from pydantic_ai.exceptions import ModelRetry

from agent.deps import AgentDeps
from api.import_commit import ImportCommitRequest, commit_import as commit_import_api
from api.loading_commit import CommitRequest, commit_load
from fastapi import HTTPException
from services.las_parser_service import parse_las_file
from vault.vault import get_file_path

from ._common import active_project, audit, conn, tool, user
from .schemas import AnalyzeLasInput, CommitLogInput, FolderLoadInput, ImportCommitInput

LOG_EXTS = (".las", ".dlis", ".lis")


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
    return [tool(analyze_las), tool(load_files_from_folder),
            tool(commit_import, kind="write", requires_approval=True),
            tool(commit_log, kind="write", requires_approval=True)]


def _discover_folder_files(folder_path: str) -> list[Path]:
    folder = Path(folder_path).expanduser().resolve()
    if not folder.is_dir():
        raise ModelRetry(f"Folder not found: {folder}. Provide an existing folder that holds LAS or DLIS files.")
    files = sorted(p for p in folder.iterdir() if p.is_file() and p.suffix.lower() in LOG_EXTS)
    if not files:
        found = sorted({p.suffix.lower() or "(no extension)" for p in folder.iterdir() if p.is_file()})
        listing = ", ".join(found[:10]) if found else "no files"
        raise ModelRetry(
            f"No LAS/DLIS files in {folder}. Extensions present: {listing}. "
            "Pass the folder that directly holds the .las/.dlis/.lis files."
        )
    return files


def _classify_file(path: Path) -> str:
    """Return 'dlis' or 'las' from the extension; content re-checks happen in commit."""
    return "dlis" if path.suffix.lower() in (".dlis", ".lis") else "las"


async def load_files_from_folder(_ctx: RunContext[AgentDeps], params: FolderLoadInput) -> dict:
    """Load every LAS/DLIS file in one folder into the active project.

    One call replaces the per-file store -> analyze -> commit chain: each file
    is vaulted first (byte-for-byte with SHA-256), then committed through the
    same /load/commit pipeline the import wizard uses. Duplicate wells are
    reused, not re-created. DLIS files commit their default depth-indexed
    frame. dry_run=True vaults without committing so the user can preview.
    """
    project_path = active_project().get("project_path", "")
    if not project_path:
        raise ModelRetry("No active project is open. Open a project first.")
    files = _discover_folder_files(params.folder_path)

    from vault.vault_store import store_file
    from database.connection import get_db as get_project_db

    # vault_files.loaded_by FKs to users(user_id): use the acting user, not a
    # literal that may not exist in the users table.
    acting_user = user(get_project_db.get_connection())[0]

    results = []
    for path in files:
        entry: dict = {"file_name": path.name}
        try:
            stored = store_file(project_path, str(path), acting_user)
            entry["vault_file_path"] = stored["file_path"]
            entry["file_type"] = _classify_file(path)
            if params.dry_run:
                entry["status"] = "vaulted_not_committed"
            else:
                commit = commit_load(CommitRequest(
                    vault_file_path=stored["file_path"],
                    filename=path.name,
                ))
                entry.update({"status": "committed", "well_id": commit.get("well_id"), "stats": commit.get("stats")})
        except ModelRetry:
            raise
        except HTTPException as exc:
            detail = exc.detail if isinstance(exc.detail, str) else "Commit failed."
            entry.update({"status": "failed", "reason": detail})
        except (FileNotFoundError, RuntimeError, ValueError, OSError) as exc:
            entry.update({"status": "failed", "reason": str(exc)})
        results.append(entry)

    committed = [r for r in results if r.get("status") == "committed"]
    failed = [r for r in results if r.get("status") == "failed"]
    if committed:
        audit(get_project_db.get_connection(), "import", "dataset", "", params.folder_path,
              f"Agent loaded {len(committed)} file(s) from folder: {params.folder_path}")
    if params.dry_run:
        status = "partial" if results else "failed"
        summary = f"Dry run: vaulted {len(results)} file(s) from {params.folder_path}, nothing committed."
    elif failed and committed:
        status = "partial"
        summary = (f"Loaded {len(committed)} of {len(results)} file(s) from {params.folder_path}. "
                   f"Failed: {', '.join(r['file_name'] for r in failed)}.")
    elif failed:
        status = "failed"
        summary = f"No files loaded from {params.folder_path}. Failed: {', '.join(r['file_name'] for r in failed)}."
    else:
        status = "complete"
        summary = f"Loaded all {len(results)} file(s) from {params.folder_path}."
    return {"status": status, "folder_path": params.folder_path, "results": results, "summary": summary}
