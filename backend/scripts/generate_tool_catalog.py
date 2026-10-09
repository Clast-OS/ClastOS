#!/usr/bin/env python3
"""Generate the agent tool catalog from the live tool registry.

`backend/agent/tools/__init__.py` owns both the full tool set (`get_tools`) and
the per-domain groupings (`_DOMAIN_GROUPS`). This script introspects that same
registry, so the catalog cannot list a tool that no longer exists or omit one
that was just added.

Agents previously hunted for tool names with wide regexes because no index
existed. This file is that index.

Usage (from repo root or backend/):
    python3 backend/scripts/generate_tool_catalog.py           # write the catalog
    python3 backend/scripts/generate_tool_catalog.py --check   # fail if stale
    python3 backend/scripts/generate_tool_catalog.py --stdout
"""
from __future__ import annotations

import argparse
import inspect
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
REPO_ROOT = BACKEND_DIR.parent
OUTPUT = REPO_ROOT / "docs" / "TOOLS.md"

MAX_SUMMARY = 96


def first_sentence(text: str | None) -> str:
    if not text:
        return ""
    line = " ".join(text.strip().split())
    for stop in (". ", "\n"):
        idx = line.find(stop)
        if 0 < idx < MAX_SUMMARY:
            line = line[: idx + 1]
            break
    if len(line) > MAX_SUMMARY:
        line = line[: MAX_SUMMARY - 1].rstrip() + "…"
    return line


def build() -> tuple[list[dict], dict[str, list[str]]]:
    sys.path.insert(0, str(BACKEND_DIR))
    from agent.tools import _DOMAIN_GROUPS, get_tools  # noqa: PLC0415

    rows: list[dict] = []
    for tool in get_tools():
        fn = getattr(tool, "function", None)
        rel, line = "unknown", None
        summary = ""
        if fn is not None:
            summary = first_sentence(
                getattr(tool, "description", None) or inspect.getdoc(fn)
            )
            try:
                source = inspect.getsourcefile(fn)
                if source:
                    try:
                        rel = str(Path(source).resolve().relative_to(REPO_ROOT))
                    except ValueError:
                        rel = Path(source).name
                line = inspect.getsourcelines(fn)[1]
            except (TypeError, OSError):
                pass
        rows.append(
            {
                "name": tool.name,
                "summary": summary,
                "ref": f"{rel}:{line}" if line else rel,
                "approval": bool(getattr(tool, "requires_approval", False)),
            }
        )

    domains: dict[str, list[str]] = {}
    for domain, collectors in _DOMAIN_GROUPS.items():
        names: list[str] = []
        for collect in collectors:
            for tool in collect():
                if tool.name not in names:
                    names.append(tool.name)
        domains[domain] = names
    return rows, domains


def render(rows: list[dict], domains: dict[str, list[str]]) -> str:
    by_name = {r["name"]: r for r in rows}
    lines = [
        "# Agent Tool Catalog",
        "",
        "<!-- GENERATED FILE — do not edit by hand. Run:",
        "     cd backend && python3 backend/scripts/generate_tool_catalog.py -->",
        "",
        "Generated from `backend/agent/tools/__init__.py`.",
        f"**{len(rows)} tools.** Lookup a tool by name here before grepping the codebase.",
        "",
        "## Domain Routing",
        "",
        "`get_tools_for_domain(domain)` returns exactly these tools per domain. "
        "An unknown domain falls back to the full set.",
        "",
        "| Domain | Tools | Names |",
        "| --- | --- | --- |",
    ]
    for domain in sorted(domains):
        names = domains[domain]
        preview = ", ".join(f"`{n}`" for n in names[:6])
        if len(names) > 6:
            preview += f", … (+{len(names) - 6})"
        lines.append(f"| `{domain}` | {len(names)} | {preview} |")

    lines += [
        "",
        "## Tools by Module",
        "",
    ]
    modules: dict[str, list[dict]] = {}
    for row in rows:
        modules.setdefault(row["ref"].rsplit(":", 1)[0], []).append(row)

    for module in sorted(modules):
        lines.append(f"### `{module}`")
        lines.append("")
        lines.append("| Tool | Approval | Purpose |")
        lines.append("| --- | --- | --- |")
        for row in sorted(modules[module], key=lambda r: r["name"]):
            approval = "yes" if row["approval"] else "no"
            lines.append(f"| `{row['name']}` | {approval} | {row['summary']} |")
        lines.append("")

    lines += ["## Name Index", "", "| Tool | Module | Domains |", "| --- | --- | --- |"]
    for row in sorted(rows, key=lambda r: r["name"]):
        serving = sorted(d for d, names in domains.items() if row["name"] in names)
        domain_cell = ", ".join(f"`{d}`" for d in serving) if serving else "—"
        module = by_name[row["name"]]["ref"].rsplit(":", 1)[0]
        lines.append(f"| `{row['name']}` | `{module}` | {domain_cell} |")
    lines.append("")
    return "\n".join(lines)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--stdout", action="store_true")
    parser.add_argument(
        "--check",
        action="store_true",
        help="exit 1 if the committed catalog differs from the live registry",
    )
    parser.add_argument(
        "paths",
        nargs="*",
        help="accepted and ignored: lint-staged appends staged filenames, "
        "but the check always covers the whole live tool registry",
    )
    args = parser.parse_args()

    rows, domains = build()
    rendered = render(rows, domains)

    if args.stdout:
        print(rendered)
        return 0

    if args.check:
        current = OUTPUT.read_text(encoding="utf-8") if OUTPUT.exists() else ""
        if current != rendered:
            print(
                f"docs/TOOLS.md is out of date ({len(rows)} tools live). "
                "Run: python3 backend/scripts/generate_tool_catalog.py",
                file=sys.stderr,
            )
            return 1
        print("docs/TOOLS.md is up to date.")
        return 0

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(rendered, encoding="utf-8")
    print(f"wrote {OUTPUT.relative_to(REPO_ROOT)} ({len(rendered.splitlines())} lines, {len(rows)} tools)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())