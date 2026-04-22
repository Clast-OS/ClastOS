import uuid

from pydantic_ai import RunContext

from agent.deps import AgentDeps
from api.import_commit import ImportCommitRequest, commit_import as commit_import_api
from services.las_parser_service import parse_las_file
from vault.vault import get_file_path

from ._common import active_project, audit, conn, tool
from .schemas import AnalyzeLasInput, ImportCommitInput


async def analyze_las(_ctx: RunContext[AgentDeps], params: AnalyzeLasInput) -> dict:
    project_path = active_project().get("project_path", "")
    full_path = get_file_path(project_path, params.vault_file_path)
    result = parse_las_file(full_path, preview_only=True)
    return {"job_id": str(uuid.uuid4()), "parser_result": result, "vault_file_path": params.vault_file_path}


async def commit_import(_ctx: RunContext[AgentDeps], params: ImportCommitInput) -> dict:
    result = commit_import_api(ImportCommitRequest.model_validate(params.model_dump()))
    audit(conn(), "import", "dataset", "", params.file_name, f"Agent committed import: {params.file_name}")
    return result


def get_import_tools() -> list:
    return [tool(analyze_las), tool(commit_import, kind="write", requires_approval=True)]
