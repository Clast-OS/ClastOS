from __future__ import annotations

import ast
from pathlib import Path

FIELDS = ("Intent", "Method", "Use when", "Avoid when", "Scope")


def parse_skill_doc(path: str) -> dict:
    text = _docstring(path)
    data = {field: "" for field in FIELDS}
    data["Params"], data["Outputs"] = {}, {}
    section = ""
    for raw in text.splitlines():
        line = raw.strip()
        if not line or line == "ClastOS user node skill.":
            continue
        if line in {"Params:", "Outputs:"}:
            section = line[:-1]
            continue
        if section and ":" in line and not any(line.startswith(f"{f}:") for f in FIELDS):
            key, value = line.split(":", 1)
            data[section][key.strip()] = value.strip()
            continue
        section = ""
        for field in FIELDS:
            prefix = f"{field}:"
            if line.startswith(prefix):
                data[field] = line[len(prefix):].strip()
    return _normalize(data, bool(text))


def _docstring(path: str) -> str:
    try:
        module = ast.parse(Path(path).read_text(encoding="utf-8"))
    except (OSError, SyntaxError):
        return ""
    return ast.get_docstring(module) or ""


def _normalize(data: dict, found: bool) -> dict:
    scope = [item.strip() for item in data["Scope"].split(",") if item.strip()]
    return {
        "found": found,
        "intent": data["Intent"],
        "method": data["Method"],
        "use_when": data["Use when"],
        "avoid_when": data["Avoid when"],
        "scope_modes": scope,
        "params": data["Params"],
        "outputs": data["Outputs"],
        "confidence": "high" if found and data["Intent"] else "low",
    }
