from __future__ import annotations

from pathlib import Path

from .record import UserNodeRecord


def write_sources(root: Path, python_path: str, python_source: str | None,
                  wiki_path: str | None, wiki_source: str | None) -> None:
    if python_source is not None:
        _target(root, python_path).write_text(python_source, encoding="utf-8")
    if wiki_path and wiki_source is not None:
        _target(root, wiki_path).write_text(wiki_source, encoding="utf-8")


def read_sources(node: UserNodeRecord) -> dict[str, str]:
    return {
        "python_source": _read(node.python_path),
        "wiki_source": _read(node.wiki_page_path),
    }


def _target(root: Path, value: str) -> Path:
    rel = Path(value)
    if rel.is_absolute() or ".." in rel.parts:
        raise ValueError("Source paths must stay inside the user-node folder.")
    target = root / rel
    target.parent.mkdir(parents=True, exist_ok=True)
    return target


def _read(value: str | None) -> str:
    if not value:
        return ""
    path = Path(value)
    try:
        return path.read_text(encoding="utf-8") if path.exists() else ""
    except OSError as exc:
        raise ValueError("Could not read user-node source file.") from exc
