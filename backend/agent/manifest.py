from .tools import get_tools


def manifest() -> list[dict[str, str]]:
    return [{"name": item.name, "kind": tool_kind(item.name)} for item in get_tools()]


def tool_kind(name: str) -> str:
    tool = next((item for item in get_tools() if item.name == name), None)
    if tool is None:
        return "read"
    return str((tool.metadata or {}).get("kind", "read"))
