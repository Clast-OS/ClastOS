from pydantic_ai import RunContext

from agent.deps import AgentDeps
from services.measurement_resolver import learn_alias, resolve_columns

from ._common import audit, conn, tool
from .schemas import BrowsePwlsInput, LearnAliasInput, ResolveColumnsInput


async def resolve_columns_tool(_ctx: RunContext[AgentDeps], params: ResolveColumnsInput) -> dict:
    return {"mapping": resolve_columns(conn(), params.columns, dataset_type=params.dataset_type)}


async def browse_pwls(_ctx: RunContext[AgentDeps], params: BrowsePwlsInput) -> dict:
    sql = "SELECT property_id, property_name, parent_name FROM pwls_properties WHERE parent_name IS NULL ORDER BY property_name"
    args = []
    if params.parent_id:
        sql = "SELECT property_id, property_name, parent_name FROM pwls_properties WHERE parent_name = ? ORDER BY property_name"
        args = [params.parent_id]
    rows = conn().execute(sql, args).fetchall()
    return {"items": [{"id": row[0], "name": row[1], "parent_id": row[2]} for row in rows]}


async def learn_alias_tool(_ctx: RunContext[AgentDeps], params: LearnAliasInput) -> dict:
    result = learn_alias(conn(), params.original_name, params.standard_mnemonic, params.source)
    audit(conn(), "learn_alias", "alias", "", params.original_name, f"Agent learned alias: {params.original_name} -> {params.standard_mnemonic}")
    return result


def get_catalog_tools() -> list:
    return [
        tool(resolve_columns_tool, name="resolve_columns"),
        tool(browse_pwls),
        tool(learn_alias_tool, name="learn_alias", kind="write", requires_approval=True),
    ]
