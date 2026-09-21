"""Tiny frontmatter parser for user-editable Markdown contracts.

Only flat `key: value` lines, `[a, b]` inline lists, and `- item`
continuation lines are supported — no YAML dependency by design.
Structured policies stay in JSON contracts; Markdown covers the rest.
"""
from __future__ import annotations


def split_frontmatter(text: str) -> tuple[dict, str]:
    lines = text.splitlines()
    if not lines or lines[0].strip() != "---":
        return {}, text
    meta_lines: list[str] = []
    rest_start = len(lines)
    for idx, line in enumerate(lines[1:], start=1):
        if line.strip() == "---":
            rest_start = idx + 1
            break
        meta_lines.append(line)
    return parse_meta(meta_lines), "\n".join(lines[rest_start:])


def parse_meta(lines: list[str]) -> dict:
    meta: dict = {}
    key: str | None = None
    for raw in lines:
        if not raw.strip() or raw.strip().startswith("#"):
            continue
        if raw.startswith((" ", "\t")) and key:
            item = raw.strip()
            if item.startswith("- "):
                meta.setdefault(key, []).append(item[2:].strip())
            continue
        if ":" not in raw:
            continue
        key, _, value = raw.partition(":")
        key, value = key.strip(), value.strip()
        if value.startswith("[") and value.endswith("]"):
            meta[key] = [item.strip() for item in value[1:-1].split(",") if item.strip()]
        elif value:
            meta[key] = value
        else:
            meta[key] = []
    return meta


def as_list(value) -> list[str]:
    if isinstance(value, list):
        return [str(item) for item in value if str(item).strip()]
    if isinstance(value, str):
        text = value.strip().strip("[]")
        return [item.strip() for item in text.split(",") if item.strip()]
    return []
