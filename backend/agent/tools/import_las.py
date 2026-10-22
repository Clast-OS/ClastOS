import uuid
from pathlib import Path

from pydantic_ai import RunContext
from pydantic_ai.exceptions import ModelRetry

from agent.deps import AgentDeps
from api.import_commit import ImportCommitRequest, commit_import as commit_import_api
from api.loading_commit import CommitRequest, commit_load
from fastapi import HTTPException
from services.las_parser_service import parse_las_headers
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


def _summarize_parse(result: dict) -> dict:
    """Compact agent-facing parse summary: identity and stats, no data arrays.

    Header-only parses carry no per-curve data statistics; full parses do.
    Either way nothing array-shaped reaches the model window. The
    import-wizard UI still gets full arrays via POST /load/analyze.
    """
    meta = result.get("well_metadata", {}) or {}
    curves = []
    for curve in result.get("curves", []) or []:
        data = curve.get("data", {}) or {}
        entry: dict = {
            "mnemonic_original": curve.get("mnemonic_original"),
            "unit_original": curve.get("unit_original"),
            "description": curve.get("description", ""),
        }
        if data.get("min") is not None:
            entry.update({
                "min": data.get("min"),
                "max": data.get("max"),
                "mean": data.get("mean"),
                "preview_points": len(data.get("values") or []),
            })
        curves.append(entry)
    depths = result.get("primary_depths") or []
    summary: dict = {
        "well_metadata": meta,
        "curve_count": len(curves),
        "curves": curves,
        "header_only": bool(result.get("header_only", False)),
        "null_summary": result.get("null_summary", {}) or {"declared_null": meta.get("NULL")},
    }
    if depths:
        summary.update({
            "depth_points_previewed": len(depths),
            "depth_from": depths[0],
            "depth_to": depths[-1],
        })
    else:
        summary.update({"depth_from": meta.get("STRT"), "depth_to": meta.get("STOP")})
    return summary


async def analyze_las(_ctx: RunContext[AgentDeps], params: AnalyzeLasInput) -> dict:
    """Preview a vault LAS file from headers only: well, depth range, curves.

    Reads the first 512KB (no data arrays), so multi-MB files preview in
    milliseconds. Returns a compact summary plus duplicate-well info.
    Commit the file with commit_log when approved.
    """
    identifier = params.vault_file_path
    file_type = _vault_file_type(identifier)
    lowered = identifier.lower()
    if (file_type or "").lower() == "dlis" or lowered.endswith(".dlis") or lowered.endswith(".lis"):
        return _dlis_refusal(identifier)
    project_path = active_project().get("project_path", "")
    full_path = get_file_path(project_path, identifier)
    if full_path.lower().endswith((".dlis", ".lis")):
        return _dlis_refusal(identifier)
    try:
        summary = _summarize_parse(parse_las_headers(full_path))
    except RuntimeError as exc:
        raise ModelRetry(str(exc)) from exc
    duplicate: dict | None = None
    meta = summary["well_metadata"]
    if meta.get("WELL") or meta.get("UWI"):
        try:
            from services.loading_service import check_duplicate_well
            duplicate = check_duplicate_well(conn(), meta.get("WELL"), meta.get("UWI"))
        except Exception:
            duplicate = None
    return {"job_id": str(uuid.uuid4()), "parser_result": summary, "duplicate_well": duplicate, "vault_file_path": identifier}


async def commit_import(_ctx: RunContext[AgentDeps], params: ImportCommitInput) -> dict:
    result = commit_import_api(ImportCommitRequest.model_validate(params.model_dump()))
    audit(conn(), "import", "dataset", "", params.file_name, f"Agent committed import: {params.file_name}")
    return result


async def commit_log(_ctx: RunContext[AgentDeps], params: CommitLogInput) -> dict:
    """Commit one vault LAS/DLIS file as log curves (DLIS loads every frame as a frame-named dataset; a logical file or frame narrows it)."""
    data = params.model_dump() if hasattr(params, "model_dump") else params
    get = data.get if isinstance(data, dict) else lambda key: getattr(data, key)
    try:
        result = commit_load(CommitRequest(
            vault_file_path=get("vault_file_path"),
            filename=get("file_name"),
            logical_file_index=get("logical_file_index"),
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


def _resolve_load_folder(explicit: str | None) -> str:
    """Folder for load_files_from_folder: explicit path wins, else the UI data directory.

    The data directory is set once in the agent panel, so repeat loads need
    no path in chat. Pointing at the project folder itself is refused (the
    vault lives there; loading from it would recurse into vault copies).
    """
    if explicit and explicit.strip():
        return explicit.strip()
    project = active_project()
    snapshot = None
    try:
        from services.agent_context import agent_context_service
        snapshot = agent_context_service.get_for_project(project.get("project_id"))
    except Exception:
        snapshot = None
    configured = (snapshot.project_context.data_directory if snapshot else None) or ""
    if configured.strip():
        return configured.strip()
    raise ModelRetry(
        "No folder given and no data directory is set. Set one in the agent"
        " panel (Browse), or pass folder_path explicitly."
    )


def _reject_project_folder(folder: Path, project_path: str) -> None:
    try:
        resolved = folder.expanduser().resolve()
        project = Path(project_path).expanduser().resolve()
        inside = resolved == project or project in resolved.parents
    except (OSError, RuntimeError):
        return
    if inside:
        raise ModelRetry(
            f"{resolved} is inside the project folder. Point at the external"
            " folder holding the originals instead."
        )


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


def _preview_vault_entry(project_path: str, vault_file_path: str, entry: dict) -> dict:
    """Attach a header-only preview (well, depths, curve count) to a folder entry.

    Reads headers, never data arrays, so the dry-run answer is complete in
    this one call and the model needs no follow-up analyze calls — each of
    which costs a full local-model turn.
    """
    from vault.vault import get_file_path

    lowered = vault_file_path.lower()
    try:
        full_path = get_file_path(project_path, vault_file_path)
    except (ValueError, FileNotFoundError, OSError):
        return entry
    try:
        if lowered.endswith((".dlis", ".lis")):
            from services.dlis_parser_service import describe_dlis_file
            described = describe_dlis_file(full_path)
            meta = described.get("well_metadata", {}) or {}
            suggested = next(
                (f for lf in described.get("logical_files", []) or []
                 for f in lf.get("frames", []) or []
                 if f.get("name") == described.get("suggested_frame")),
                {},
            )
            entry.update({
                "well": meta.get("WELL", "Unknown"),
                "start": meta.get("STRT"), "stop": meta.get("STOP"),
                "curves": len(suggested.get("channels", []) or []),
                "suggested_frame": described.get("suggested_frame"),
            })
        else:
            summary = _summarize_parse(parse_las_headers(full_path))
            meta = summary["well_metadata"]
            entry.update({
                "well": meta.get("WELL", "Unknown"),
                "start": meta.get("STRT"), "stop": meta.get("STOP"),
                "step": meta.get("STEP"),
                "curves": summary["curve_count"],
            })
    except (RuntimeError, ValueError, OSError):
        entry["preview_error"] = "header preview failed; commit will report the cause"
    return entry


def _reuse_vault_entry(conn, source: Path) -> dict | None:
    """Reuse the vault row when these exact bytes are already vaulted.

    Repeat dry-runs otherwise copy + re-hash multi-MB files every time and
    pile duplicate vault rows. Content-identical by SHA-256, so reuse is safe.
    """
    from vault.vault_store import compute_sha256

    try:
        digest = compute_sha256(str(source))
    except OSError:
        return None
    row = conn.execute(
        "SELECT file_path FROM vault_files WHERE checksum_sha256 = ? AND file_name = ?",
        [digest, source.name],
    ).fetchone()
    if not row:
        return None
    return {"file_path": row[0], "reused": True}


async def load_files_from_folder(_ctx: RunContext[AgentDeps], params: FolderLoadInput) -> dict:
    """Load every LAS/DLIS file in one folder into the active project.

    One call replaces the per-file store -> analyze -> commit chain: each file
    is vaulted first (byte-for-byte with SHA-256, reused when already
    vaulted), previewed from headers only, then committed through the same
    /load/commit pipeline the import wizard uses. Duplicate wells are
    reused, not re-created. DLIS files commit every depth-indexed frame as
    its own frame-named dataset. dry_run=True vaults without committing; the
    header preview in each entry is the whole answer, no follow-up analyze
    calls needed.
    folder_path is optional: omitted, the agent panel's data directory is
    used when set. A request referring to that panel directory is complete on
    its own; use dry_run=false for an actual import unless the user requests a preview.
    """
    project_path = active_project().get("project_path", "")
    if not project_path:
        raise ModelRetry("No active project is open. Open a project first.")
    folder_path = _resolve_load_folder(params.folder_path)
    _reject_project_folder(Path(folder_path).expanduser(), project_path)
    files = _discover_folder_files(folder_path)

    from vault.vault_store import store_file
    from database.connection import get_db as get_project_db

    # vault_files.loaded_by FKs to users(user_id): use the acting user, not a
    # literal that may not exist in the users table.
    acting_user = user(get_project_db.get_connection())[0]

    results = []
    for path in files:
        entry: dict = {"file_name": path.name}
        try:
            reused = _reuse_vault_entry(get_project_db.get_connection(), path)
            if reused is not None:
                stored = reused
                entry["vaulted"] = "reused"
            else:
                stored = store_file(project_path, str(path), acting_user)
            entry["vault_file_path"] = stored["file_path"]
            entry["file_type"] = _classify_file(path)
            _preview_vault_entry(project_path, stored["file_path"], entry)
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
        audit(get_project_db.get_connection(), "import", "dataset", "", folder_path,
              f"Agent loaded {len(committed)} file(s) from folder: {folder_path}")
    if params.dry_run:
        status = "partial" if results else "failed"
        summary = f"Dry run: vaulted {len(results)} file(s) from {folder_path}, nothing committed."
    elif failed and committed:
        status = "partial"
        summary = (f"Loaded {len(committed)} of {len(results)} file(s) from {folder_path}. "
                   f"Failed: {', '.join(r['file_name'] for r in failed)}.")
    elif failed:
        status = "failed"
        summary = f"No files loaded from {folder_path}. Failed: {', '.join(r['file_name'] for r in failed)}."
    else:
        status = "complete"
        summary = f"Loaded all {len(results)} file(s) from {folder_path}."
    return {
        "status": status, "folder_path": folder_path, "results": results,
        "summary": summary,
        "follow_up": "none: wells, depths, and curve counts are all in results — "
                     "report them and stop without further tool calls",
    }
