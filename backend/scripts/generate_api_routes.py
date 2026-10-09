#!/usr/bin/env python3
"""Generate the API route table from the live FastAPI router registry.

`backend/api/registry.py` is the single source of truth for which routers are
mounted. This script reads that same registry, so the generated table cannot
drift from the running app the way a hand-maintained one does.

Usage (from repo root or backend/):
    python3 backend/scripts/generate_api_routes.py           # write the table
    python3 backend/scripts/generate_api_routes.py --check   # fail if stale
    python3 backend/scripts/generate_api_routes.py --stdout
"""
from __future__ import annotations

import argparse
import inspect
import sys
from collections import defaultdict
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
REPO_ROOT = BACKEND_DIR.parent
OUTPUT = REPO_ROOT / "docs" / "codemap" / "api-routes.md"

# Ordering by first path segment keeps the generated table readable and diffable.
SEGMENT_ORDER = [
    "current-user", "canvases", "projects", "project", "catalog", "curves", "zones",
    "zone", "formation", "workflow", "scope", "crossplot", "histogram", "vault",
    "inventory", "intent", "ontology", "import", "agent", "commands", "nl", "user-nodes",
    "loading", "events",
]


def collect() -> dict[str, list[tuple[str, str, str]]]:
    """Group live routes by owning module, preserving declaration order."""
    sys.path.insert(0, str(BACKEND_DIR))
    from api.registry import ROUTERS  # noqa: PLC0415  (needs sys.path first)

    grouped: dict[str, list[tuple[str, str, str]]] = defaultdict(list)
    for router in ROUTERS:
        for route in router.routes:
            methods = sorted(getattr(route, "methods", None) or set())
            if not methods:
                continue
            if getattr(route, "name", "").startswith("openapi"):
                continue
            endpoint = getattr(route, "endpoint", None)
            if endpoint is None:
                continue
            try:
                source = inspect.getsourcefile(endpoint)
                lineno = inspect.getsourcelines(endpoint)[1]
            except (TypeError, OSError):
                source, lineno = None, None
            ref = "unknown"
            if source:
                try:
                    rel = Path(source).resolve().relative_to(REPO_ROOT)
                except ValueError:
                    rel = Path(source).name
                ref = f"{rel}:{lineno}" if lineno else str(rel)
            verb = ",".join(m for m in methods if m not in {"HEAD", "OPTIONS"})
            grouped[str(rel.parent) if source else "unknown"].append((verb, route.path, ref))
    return grouped


def sort_key(name: str) -> tuple[int, str]:
    first = name.split("/")[-1].replace("_routes", "")
    return (SEGMENT_ORDER.index(first), name) if first in SEGMENT_ORDER else (len(SEGMENT_ORDER), name)


def render(grouped: dict[str, list[tuple[str, str, str]]]) -> str:
    total = sum(len(v) for v in grouped.values())
    lines = [
        "# API Route Table",
        "",
        "<!-- GENERATED FILE — do not edit by hand. Regenerate with:",
        "     cd backend && python3 backend/scripts/generate_api_routes.py -->",
        "",
        f"Generated from `backend/api/registry.py` (`ROUTERS`). "
        f"**{total} routes across {len(grouped)} modules.**",
        "",
    ]
    for module in sorted(grouped, key=sort_key):
        routes = grouped[module]
        lines.append(f"## `{module}`")
        lines.append("")
        lines.append("| Method | Path | Source |")
        lines.append("| --- | --- | --- |")
        for verb, path, ref in routes:
            lines.append(f"| `{verb}` | `{path}` | `{ref}` |")
        lines.append("")
    return "\n".join(lines)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--stdout", action="store_true", help="print the table instead of writing it")
    parser.add_argument(
        "--check",
        action="store_true",
        help="exit 1 if the committed table differs from live routes (does not write)",
    )
    parser.add_argument(
        "paths",
        nargs="*",
        help="accepted and ignored: lint-staged appends staged filenames, "
        "but the check always covers the whole live route registry",
    )
    args = parser.parse_args()

    rendered = render(collect())

    if args.stdout:
        print(rendered)
        return 0

    if args.check:
        current = OUTPUT.read_text(encoding="utf-8") if OUTPUT.exists() else ""
        if current != rendered:
            print(
                f"{OUTPUT.relative_to(REPO_ROOT)} is out of date. "
                "Run: python3 backend/scripts/generate_api_routes.py",
                file=sys.stderr,
            )
            return 1
        print(f"{OUTPUT.relative_to(REPO_ROOT)} is up to date.")
        return 0

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(rendered, encoding="utf-8")
    print(f"wrote {OUTPUT.relative_to(REPO_ROOT)} ({len(rendered.splitlines())} lines)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())