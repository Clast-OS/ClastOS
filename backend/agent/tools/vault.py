from pydantic_ai import RunContext, Tool
from pydantic_ai.exceptions import ModelRetry

from agent.deps import AgentDeps
from database.connection_project import get_active_project
from vault.vault import list_vault_files, verify_file

from .schemas import FileIdInput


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


def get_vault_tools() -> list[Tool]:
    return [Tool(list_vault_files_tool, name="list_vault_files"), Tool(verify_vault_file)]
