from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True)
class PortDef:
    id: str
    type: str


@dataclass(frozen=True)
class NodeDef:
    type: str
    inputs: tuple[PortDef, ...]
    outputs: tuple[PortDef, ...]
    default_skill: str
    execute: Callable[..., dict[str, Any]]
