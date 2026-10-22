import uuid

from pydantic_ai import RunContext
from pydantic_ai.exceptions import ModelRetry

from agent.deps import AgentDeps
from services.dlis_parser_service import describe_dlis_file
from vault.vault import get_file_path

from ._common import active_project, conn, tool
from .schemas import AnalyzeDlisInput, InventoryDlisInput


def _vault_file_type(identifier: str) -> str | None:
    try:
        row = conn().execute(
            "SELECT file_type FROM vault_files WHERE file_id = ? OR file_path = ?",
            [identifier, identifier],
        ).fetchone()
    except Exception:
        return None
    return row[0] if row else None


async def inventory_dlis_holdings(_ctx: RunContext[AgentDeps], params: InventoryDlisInput) -> dict:
    """List DLIS holdings per well from filenames and caller hints.

    Scoping step before parsing: never reads DLIS bytes. Wells without an
    LAS sibling load through ``analyze_dlis`` — none are automatic
    exceptions anymore.
    """
    from services.dlis_inventory import list_dlis_holdings

    return list_dlis_holdings(conn(), params.well_hints, params.family_hints)


async def analyze_dlis(_ctx: RunContext[AgentDeps], params: AnalyzeDlisInput) -> dict:
    """Describe DLIS holdings from headers only: logical files, frames, channels.

    Reads metadata plus one index array per frame — no channel bulk data —
    so multi-MB files describe in milliseconds. Suggests the default frame;
    follow with ``resolve_columns`` and ``commit_import`` (approval-gated),
    or ``commit_log``, which loads every depth-indexed frame as its own
    frame-named dataset unless a logical file or frame narrows it.
    """
    identifier = params.vault_file_path
    file_type = _vault_file_type(identifier)
    lowered = identifier.lower()
    if file_type and file_type.lower() == "las":
        return {
            "status": "use_analyze_las",
            "vault_file_path": identifier,
            "guidance": "This is an LAS file — preview it with analyze_las instead.",
        }
    if (
        file_type
        and file_type.lower() not in ("dlis", "other", "ascii", "unknown")
        and not lowered.endswith((".dlis", ".lis"))
    ):
        return {
            "status": "not_dlis",
            "vault_file_path": identifier,
            "guidance": f"Vault file is typed '{file_type}', not DLIS.",
        }
    project_path = active_project().get("project_path", "")
    full_path = get_file_path(project_path, identifier)
    try:
        result = describe_dlis_file(
            full_path,
            logical_file_index=params.logical_file_index,
            frame_name=params.frame_name,
        )
    except (FileNotFoundError, RuntimeError, ValueError) as exc:
        raise ModelRetry(str(exc)) from exc
    return {"job_id": str(uuid.uuid4()), "parser_result": result, "vault_file_path": identifier}


def get_dlis_inventory_tools() -> list:
    return [tool(inventory_dlis_holdings)]


def get_dlis_parse_tools() -> list:
    return [tool(analyze_dlis)]


def get_dlis_tools() -> list:
    return [*get_dlis_inventory_tools(), *get_dlis_parse_tools()]
