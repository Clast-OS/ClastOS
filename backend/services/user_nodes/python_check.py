from __future__ import annotations

import ast
from pathlib import Path


def has_entrypoint(path: Path, name: str) -> bool:
    tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
    for node in tree.body:
        if isinstance(node, ast.FunctionDef) and node.name == name:
            return _has_signature(node)
    return False


def _has_signature(node: ast.FunctionDef) -> bool:
    args = [item.arg for item in node.args.args]
    return args[:3] == ["context", "inputs", "params"]
