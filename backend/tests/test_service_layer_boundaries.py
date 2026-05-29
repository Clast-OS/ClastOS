"""Architecture guardrails for selected Layer 2 services."""
from __future__ import annotations

import ast
from pathlib import Path


SERVICE_FILES = [
    "services/loading_service.py",
    "services/curve_data.py",
    "services/curve_metadata.py",
    "services/workflow_library.py",
]


def _imports_for(path: str) -> set[str]:
    tree = ast.parse(Path(path).read_text(encoding="utf-8"))
    imports: set[str] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            imports.update(alias.name for alias in node.names)
        if isinstance(node, ast.ImportFrom) and node.module:
            imports.add(node.module)
    return imports


def test_services_do_not_import_api_or_fastapi() -> None:
    disallowed = ("api", "api.", "fastapi", "fastapi.")
    for path in SERVICE_FILES:
        imports = _imports_for(path)
        leaked = sorted(
            name for name in imports if name == disallowed[0] or name == disallowed[2]
            or name.startswith(disallowed[1]) or name.startswith(disallowed[3])
        )
        assert leaked == [], f"{path} leaks API framework imports: {leaked}"
