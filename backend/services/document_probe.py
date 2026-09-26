"""Cheap document metadata/text probes; OCR remains an explicit second step."""
from __future__ import annotations

import json
import re
import zipfile
from pathlib import Path
from typing import Any

from services.archive_intake.scan import resolve_root

MAX_PAGES = 20
MAX_TEXT_CHARS = 100_000
TERMS = ("formation", "tops", "pressure", "porosity", "density", "neutron", "well", "depth")


def _path(root: str, relative_path: str) -> Path:
    base = resolve_root(root)
    path = (base / relative_path).resolve()
    if not path.is_relative_to(base) or not path.is_file():
        raise ValueError("Document asset must be a file inside the selected archive root.")
    return path


def _mentions(text: str) -> list[str]:
    lower = text.lower()
    return [term for term in TERMS if re.search(rf"\b{re.escape(term)}\b", lower)]


_TEXT_WELL_PATTERN = re.compile(r"\b\d{1,2}[/_-]\d{1,2}-[A-Z0-9][A-Z0-9_-]*\b", re.I)
_PATH_WELL_PATTERN = re.compile(r"\b\d{1,2}[/_-]\d{1,2}-[A-Z0-9][A-Z0-9_-]*(?:\s+[A-Z](?=\s|/|$))?\b", re.I)
_CANDIDATE_TERMS = (
    ("formation_tops", ("formation top", "formation tops", "top depth", "base depth", "tops")),
    ("core_data", ("core", "porosity", "permeability", "reservoir quality")),
    ("facies", ("facies", "lithology", "lithofacies")),
    ("pressure", ("pressure", "hpt", "cased-hole", "drawdown")),
)


def _normalize_well(value: str) -> str:
    parts = re.split(r"[/_]", value.strip(), maxsplit=1)
    return "/".join(parts) if len(parts) == 2 else value.strip()


def _well_candidates(relative_path: str, text: str) -> list[str]:
    path_values = [_normalize_well(value) for value in _PATH_WELL_PATTERN.findall(relative_path)]
    text_values = [_normalize_well(value) for value in _TEXT_WELL_PATTERN.findall(text)]
    values = path_values + [value for value in text_values
                            if not any(path_value.startswith(value) for path_value in path_values)]
    values = [value for value in values if not any(other != value and other.startswith(value) for other in path_values)]
    filtered = []
    for value in values:
        if any(token in value.upper() for token in ("NO-A", "NO-TD", "N/A")):
            continue
        filtered.append(value)
    return list(dict.fromkeys(filtered))


def _document_kind(text: str, relative_path: str = "") -> str:
    path_lower = relative_path.lower()
    if "mudlog" in path_lower or "mud_log" in path_lower:
        return "mudlog"
    if "core" in path_lower:
        return "core_data"
    lower = text.lower()
    for kind, terms in _CANDIDATE_TERMS:
        if any(term in lower for term in terms):
            return kind
    return "report"


def _extract_candidates(pages: list[dict[str, Any]], well_candidates: list[str]) -> list[dict[str, Any]]:
    candidates = []
    for page in pages:
        for raw_line in str(page.get("text", "")).splitlines():
            line = re.sub(r"\s+", " ", raw_line).strip()
            if not line:
                continue
            lower = line.lower()
            for kind, terms in _CANDIDATE_TERMS:
                if any(term in lower for term in terms):
                    candidates.append({
                        "well_name": well_candidates[0] if len(well_candidates) == 1 else None,
                        "page_index": page.get("page"),
                        "candidate_type": kind,
                        "evidence_text": line[:500],
                        "data_json": json.dumps({"raw_line": line}),
                        "evidence_status": "candidate",
                    })
                    break
            if len(candidates) >= 200:
                return candidates
    return candidates


def _probe_pdf(path: Path, max_pages: int) -> dict[str, Any]:
    from pypdf import PdfReader
    reader = PdfReader(str(path))
    pages = []
    text_chars = 0
    for index, page in enumerate(reader.pages[:max_pages]):
        text = (page.extract_text() or "").strip()
        text_chars += len(text)
        pages.append({"page": index, "text": text[:10_000]})
    total_pages = len(reader.pages)
    scanned = sum(not page["text"] for page in pages)
    return {"page_count": total_pages, "processed_pages": len(pages),
            "text_chars": text_chars, "text_status": "scanned" if scanned == len(pages) else "native_text",
            "ocr_recommended": scanned > 0, "pages": pages,
            "truncated": total_pages > max_pages}


def _probe_docx(path: Path) -> dict[str, Any]:
    with zipfile.ZipFile(path) as archive:
        xml = archive.read("word/document.xml").decode("utf-8", errors="replace")
    text = re.sub(r"<[^>]+>", " ", xml)
    text = re.sub(r"\s+", " ", text).strip()
    return {"page_count": None, "processed_pages": 1, "text_chars": len(text),
            "text_status": "native_text", "ocr_recommended": False,
            "pages": [{"page": 0, "text": text[:10_000]}], "truncated": False}


def probe_document(root: str, relative_path: str, *, max_pages: int = 5) -> dict[str, Any]:
    path = _path(root, relative_path)
    suffix = path.suffix.lower()
    page_limit = max(1, min(int(max_pages), MAX_PAGES))
    if suffix == ".pdf":
        result = _probe_pdf(path, page_limit)
    elif suffix == ".docx":
        result = _probe_docx(path)
    elif suffix == ".txt":
        text = path.read_text(encoding="utf-8", errors="replace")
        result = {"page_count": None, "processed_pages": 1, "text_chars": len(text),
                  "text_status": "native_text", "ocr_recommended": False,
                  "pages": [{"page": 0, "text": text[:10_000]}], "truncated": len(text) > MAX_TEXT_CHARS}
    else:
        raise ValueError("Document probe supports PDF, DOCX, and TXT only.")
    text = "\n".join(page.get("text", "") for page in result["pages"])
    well_candidates = _well_candidates(relative_path, text)
    document_kind = _document_kind(text, relative_path)
    candidates = _extract_candidates(result["pages"], well_candidates)
    evidence_status = "ocr_required" if result["ocr_recommended"] else (
        "candidates_extracted" if candidates else "no_candidates"
    )
    result["mentions"] = _mentions(text)
    result.update({"path": relative_path, "format": suffix.lstrip("."),
                   "text": text[:MAX_TEXT_CHARS], "well_candidates": well_candidates,
                   "document_kind": document_kind, "candidates": candidates,
                   "evidence_status": evidence_status,
                   "probe_json": json.dumps({"mentions": result["mentions"],
                                             "well_candidates": well_candidates,
                                             "document_kind": document_kind,
                                             "evidence_status": evidence_status,
                                             "text_status": result["text_status"],
                                             "ocr_recommended": result["ocr_recommended"]})})
    return result
