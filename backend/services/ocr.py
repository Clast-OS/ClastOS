"""Bounded local OCR for selected archive documents.

The default engine is RapidOCR's ONNX Runtime deployment. Imports and model
initialization are lazy so normal ClastOS startup does not load OCR models.
"""
from __future__ import annotations

import threading
from pathlib import Path
from typing import Any

import numpy as np

from services.archive_intake.scan import resolve_root

MAX_PAGES = 20
MIN_DPI = 100
MAX_DPI = 300
MAX_FILE_BYTES = 200 * 1024 * 1024
MAX_TEXT_CHARS = 200_000
TEXT_PAGE_THRESHOLD = 40
IMAGE_SUFFIXES = {".png", ".jpg", ".jpeg", ".tif", ".tiff", ".bmp", ".webp"}

_engine = None
_engine_lock = threading.Lock()


def ocr_status() -> dict[str, Any]:
    """Report availability without loading the OCR model."""
    try:
        import rapidocr  # noqa: F401
        import onnxruntime  # noqa: F401
    except Exception as exc:  # pragma: no cover - depends on local install
        return {"available": False, "backend": "rapidocr", "reason": str(exc)}
    return {
        "available": True,
        "backend": "rapidocr",
        "model": "PP-OCRv6",
        "runtime": "onnxruntime",
        "device": "local",
    }


def _get_engine():
    global _engine
    if _engine is None:
        with _engine_lock:
            if _engine is None:
                from rapidocr import RapidOCR
                _engine = RapidOCR()
    return _engine


def _asset_path(root: str, relative_path: str) -> Path:
    base = resolve_root(root)
    candidate = (base / relative_path).resolve()
    if not candidate.is_relative_to(base):
        raise ValueError("OCR path must stay inside the selected archive root.")
    if not candidate.is_file():
        raise ValueError(f"OCR asset does not exist: {relative_path}")
    if candidate.stat().st_size > MAX_FILE_BYTES:
        raise ValueError("OCR asset exceeds the 200 MB local limit.")
    return candidate


def _serialise_result(result: Any) -> dict[str, Any]:
    texts = list(getattr(result, "txts", ()) or ())
    scores = list(getattr(result, "scores", ()) or ())
    boxes = getattr(result, "boxes", None)
    blocks = []
    for index, text in enumerate(texts):
        score = scores[index] if index < len(scores) else None
        box = boxes[index] if boxes is not None and index < len(boxes) else None
        if hasattr(box, "tolist"):
            box = box.tolist()
        blocks.append({
            "text": str(text),
            "score": float(score) if score is not None else None,
            "box": box,
        })
    return {
        "text": "\n".join(str(text) for text in texts),
        "blocks": blocks,
        "elapsed": float(getattr(result, "elapse", 0.0) or 0.0),
    }


def _ocr_array(image: np.ndarray) -> dict[str, Any]:
    return _serialise_result(_get_engine()(image))


def _pdf_page_text(path: Path, page_index: int) -> str:
    try:
        from pypdf import PdfReader
    except ImportError:
        return ""
    try:
        return (PdfReader(str(path)).pages[page_index].extract_text() or "").strip()
    except Exception:
        return ""


def _ocr_pdf_page(path: Path, page_index: int, dpi: int) -> dict[str, Any]:
    import pypdfium2 as pdfium

    document = pdfium.PdfDocument(str(path))
    page = None
    bitmap = None
    try:
        page = document[page_index]
        bitmap = page.render(scale=dpi / 72)
        image = np.asarray(bitmap.to_pil().convert("RGB"))
        return _ocr_array(image)
    finally:
        if bitmap is not None:
            bitmap.close()
        if page is not None:
            page.close()
        document.close()


def ocr_asset(root: str, relative_path: str, *, max_pages: int = 10,
              dpi: int = 180, text_threshold: int = TEXT_PAGE_THRESHOLD) -> dict[str, Any]:
    """OCR one image or bounded PDF page set from an external archive."""
    page_limit = max(1, min(int(max_pages), MAX_PAGES))
    render_dpi = max(MIN_DPI, min(int(dpi), MAX_DPI))
    path = _asset_path(root, relative_path)
    suffix = path.suffix.lower()
    if suffix not in IMAGE_SUFFIXES and suffix != ".pdf":
        raise ValueError("Local OCR supports PDF and common image formats only.")
    if suffix in IMAGE_SUFFIXES:
        pages = [{"page": 0, "source": "ocr", **_ocr_array(np.asarray(_load_image(path)))}]
        page_count = 1
    else:
        import pypdfium2 as pdfium
        document = pdfium.PdfDocument(str(path))
        page_count = len(document)
        document.close()
        pages = []
        for index in range(min(page_count, page_limit)):
            text = _pdf_page_text(path, index)
            if len(text) >= text_threshold:
                pages.append({"page": index, "source": "pdf_text", "text": text,
                              "blocks": [], "elapsed": 0.0})
            else:
                pages.append({"page": index, "source": "ocr",
                              **_ocr_pdf_page(path, index, render_dpi)})
    text = "\n".join(page.get("text", "") for page in pages)
    truncated = len(text) > MAX_TEXT_CHARS
    return {
        "path": relative_path,
        "backend": "rapidocr",
        "status": "ok",
        "page_count": page_count,
        "processed_pages": len(pages),
        "truncated": truncated or page_count > page_limit,
        "dpi": render_dpi,
        "text": text[:MAX_TEXT_CHARS],
        "pages": pages,
        "warnings": ["OCR output is evidence, not an authoritative semantic mapping."],
    }


def _load_image(path: Path):
    from PIL import Image
    with Image.open(path) as image:
        return image.convert("RGB")
