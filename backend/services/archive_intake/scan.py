"""Read-only bulk scan of an external archive folder.

Paginated so thousand-file archives stream through the agent without
timeouts. Never writes outside ClastOS project metadata.
"""
from __future__ import annotations

import hashlib
import os
from pathlib import Path

from database.connection_project import get_active_project

PAGE_DEFAULT = 50
SAMPLE_BYTES = 1 << 20

# Directories that never hold source logs: vault copies would flood results
# with duplicates, the rest is tooling/metadata. Pruned from every walk.
SKIP_DIRS = frozenset({
    "vault", "metadata", "UserNodes", "UserSOPs", "node_modules",
    ".git", "__pycache__", ".pytest_cache",
})


def resolve_root(root: str) -> Path:
    path = Path(root or "").expanduser()
    if not path.is_absolute():
        raise ValueError(f"Archive path must be absolute, got {root!r}.")
    resolved = path.resolve()
    if not resolved.is_dir():
        raise ValueError(f"Archive path is not a directory: {root!r}.")
    project = get_active_project().get("project_path")
    if project and str(resolved).startswith(str(Path(project).resolve())):
        raise ValueError("Point at the external archive, not the project folder.")
    return resolved


def scan_archive(root: str, cursor: int = 0, limit: int = PAGE_DEFAULT,
                 extensions: list[str] | None = None) -> dict:
    resolved = resolve_root(root)
    wanted = {ext.lower().lstrip(".") for ext in (extensions or [])}
    rows: list[dict] = []
    histogram: dict[str, dict] = {}
    ignored_files: list[str] = []
    total_bytes = 0
    for dirpath, dirnames, filenames in os.walk(resolved):
        dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]
        for name in filenames:
            if name == ".DS_Store":
                ignored_files.append(str(Path(dirpath, name).relative_to(resolved)))
                continue
            ext = Path(name).suffix.lower().lstrip(".")
            if wanted and ext not in wanted:
                continue
            full = Path(dirpath) / name
            try:
                stat = full.stat()
                size, mtime = stat.st_size, stat.st_mtime
            except OSError:
                continue
            rel = str(full.relative_to(resolved))
            rows.append({"path": rel, "size": size, "mtime": mtime, "ext": ext})
            slot = histogram.setdefault(ext or "no_ext", {"count": 0, "bytes": 0})
            slot["count"] += 1
            slot["bytes"] += size
            total_bytes += size
    rows.sort(key=lambda row: row["path"])
    page = rows[cursor:cursor + limit]
    following = cursor + limit
    return {
        "root": str(resolved),
        "total_files": len(rows),
        "total_bytes": total_bytes,
        "histogram": histogram,
        "ignored_files": ignored_files,
        "files": page,
        "next_cursor": following if following < len(rows) else None,
    }


def hash_files(root: str, rel_paths: list[str], sample_threshold_mb: float = 50.0) -> dict:
    resolved = resolve_root(root)
    cache = _cache()
    results: list[dict] = []
    for rel in rel_paths:
        full = resolved / rel
        digest = cache.get(rel)
        method = "cache"
        if digest is None:
            try:
                size = full.stat().st_size
            except OSError:
                results.append({"path": rel, "error": "unreadable"})
                continue
            sampled = size > sample_threshold_mb * (1 << 20)
            digest = _md5(full, sampled=sampled)
            method = "sampled" if sampled else "full"
            cache[rel] = digest
        results.append({"path": rel, "md5": digest, "method": method})
    _save_cache(cache)
    return {"root": str(resolved), "files": results}


def _md5(full: Path, sampled: bool) -> str:
    digest = hashlib.md5()
    with open(full, "rb") as handle:
        if not sampled:
            for chunk in iter(lambda: handle.read(1 << 20), b""):
                digest.update(chunk)
            return digest.hexdigest()
        head = handle.read(SAMPLE_BYTES)
        digest.update(head)
        try:
            handle.seek(-SAMPLE_BYTES, os.SEEK_END)
            digest.update(handle.read(SAMPLE_BYTES))
        except OSError:
            pass
        return "sample:" + digest.hexdigest()


def _cache_path() -> Path | None:
    project = get_active_project().get("project_path")
    if not project:
        return None
    folder = Path(project) / "metadata" / "archive_md5"
    folder.mkdir(parents=True, exist_ok=True)
    return folder / "cache.csv"


def _cache() -> dict:
    path = _cache_path()
    rows: dict[str, str] = {}
    if path is None or not path.exists():
        return rows
    for line in path.read_text(encoding="utf-8").splitlines():
        if "," in line:
            rel, digest = line.split(",", 1)
            rows[rel.strip()] = digest.strip()
    return rows


def _save_cache(rows: dict) -> None:
    path = _cache_path()
    if path is None:
        return
    path.write_text("\n".join(f"{rel},{digest}" for rel, digest in sorted(rows.items())), encoding="utf-8")
