from pydantic_ai import RunContext

from agent.deps import AgentDeps

from ._common import tool
from .schemas import NavigateWellInput, ViewInput


def _payload(name: str, params: dict) -> dict:
    return {"ui_action": True, "action": name, "params": params}


async def switch_view(_ctx: RunContext[AgentDeps], params: ViewInput) -> dict:
    return _payload("switch_view", params.model_dump())


async def navigate_to_well(_ctx: RunContext[AgentDeps], params: NavigateWellInput) -> dict:
    return _payload("navigate_to_well", params.model_dump())


async def open_import_wizard(_ctx: RunContext[AgentDeps]) -> dict:
    return _payload("open_import_wizard", {})


async def open_settings(_ctx: RunContext[AgentDeps]) -> dict:
    return _payload("open_settings", {})


async def open_agent_panel(_ctx: RunContext[AgentDeps]) -> dict:
    return _payload("open_agent_panel", {})


def get_ui_action_tools() -> list:
    return [tool(switch_view), tool(navigate_to_well), tool(open_import_wizard), tool(open_settings), tool(open_agent_panel)]
