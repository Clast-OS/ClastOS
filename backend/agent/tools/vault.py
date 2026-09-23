from pydantic_ai import RunContext
from pydantic_ai.exceptions import ModelRetry

from agent.deps import AgentDeps
from database.connection_project import get_active_project
from vault.vault import list_vault_files, store_file, verify_file

from ._common import audit, conn, tool, user
from .schemas import FileIdInput, VaultStoreInput


def _project_path() -> str:
    path = get_active_project().get("project_path")
    if not path:
        raise ModelRetry("No active project is open.")
    return path


async def list_vault_files_tool(_ctx: RunContext[AgentDeps]) -> dict:
    _project_path()
    return {"files": list_vault_files()}


async def verify_vault_file(_ctx: RunContext[AgentDeps], params: FileIdInput) -> dict:
    return {"file_id": params.file_id, "is_verified": verify_file(_project_path(), params.file_id)}


async def store_vault_file(_ctx: RunContext[AgentDeps], params: VaultStoreInput) -> dict:
    from database.connection import get_db

    # vault_files.loaded_by FKs to users(user_id): use the acting user, not a
    # literal that may not exist in the users table.
    acting_user = user(get_db.get_connection())[0]
    result = store_file(_project_path(), params.source_file_path, acting_user, params.well_id)
    audit(conn(), "store", "vault_file", result.get("file_id", ""), params.source_file_path, f"Agent stored vault file: {params.source_file_path}")
    return result


def get_vault_tools() -> list:
    return [
        tool(list_vault_files_tool, name="list_vault_files"),
        tool(verify_vault_file),
        tool(store_vault_file, kind="write", requires_approval=True),
    ]
