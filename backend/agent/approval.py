from collections.abc import Callable
from typing import Any


def requires_approval(tool_fn: Callable[..., Any]) -> Callable[..., Any]:
    tool_fn.__requires_approval__ = True
    return tool_fn
