import asyncio
import inspect

from pydantic_ai import RunContext

from agent.deps import AgentDeps
from agent.tools import get_tools
from database.connection_project import get_active_project


def _tools() -> dict:
    return {tool.name: tool for tool in get_tools()}


def manifest_rows() -> list[dict[str, str]]:
    return [{"name": name, "kind": tool_kind(name)} for name in _tools()]


def tool_kind(name: str) -> str:
    tool = _tools().get(name)
    if tool is None:
        raise KeyError(f"Unknown tool: {name}")
    return str((tool.metadata or {}).get("kind", "read"))


def tool_schemas() -> list[dict]:
    rows = []
    for tool in _tools().values():
        rows.append({"function": {
            "name": tool.name,
            "description": tool.description,
            "parameters": tool.function_schema.json_schema,
        }})
    return rows


async def _invoke(name: str, arguments: dict) -> dict:
    tool = _tools().get(name)
    if tool is None:
        raise KeyError(f"Unknown tool: {name}")
    active = get_active_project()
    deps = AgentDeps(active.get("project_id"), {}, f"test-{name}", active.get("project_path"))
    ctx = RunContext(deps=deps, model=None, usage=None, prompt="test", messages=[], tool_name=name)
    args = [ctx] if tool.takes_ctx else []
    if tool.function_schema.single_arg_name:
        param = inspect.signature(tool.function).parameters[tool.function_schema.single_arg_name]
        value = param.annotation.model_validate(arguments) if hasattr(param.annotation, "model_validate") else arguments
        args.append(value)
    return await tool.function(*args)


def invoke_tool(name: str, arguments: dict | None = None) -> dict:
    return asyncio.run(_invoke(name, arguments or {}))
