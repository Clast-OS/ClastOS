# Local OCR for archive investigation

ClastOS uses RapidOCR with ONNX Runtime as the default local OCR engine. It runs on the local machine and does not upload source documents.

## Why RapidOCR

RapidOCR is an Apache-2.0 OCR toolkit that packages PaddleOCR-derived models for ONNX Runtime. It supports macOS and provides small PP-OCRv6 models suitable for bounded document inspection. The runtime and model artifacts are loaded lazily so normal ClastOS startup does not initialize OCR.

The OCR skill is deliberately separate from broad archive reconnaissance. A folder scan records PDFs and images cheaply; OCR runs only after the agent selects a document or image.

## Installation

Install the backend requirements in the ClastOS Python environment:

```bash
python3 -m pip install -r backend/requirements.txt
```

The OCR-specific packages are:

- `rapidocr`
- `onnxruntime`
- `pypdf`
- `pypdfium2`
- `Pillow`

The first OCR call may initialize or download the small model files. Later calls reuse the loaded engine.

## Agent tools

Check availability:

```text
ocr_status
```

Run OCR on one selected archive asset:

```text
ocr_asset(
  root="/absolute/external/archive",
  relative_path="reports/scan.pdf",
  max_pages=10,
  dpi=180
)
```

The tool returns:

- OCR backend and model identity.
- Page count and processed page count.
- Per-page text.
- OCR blocks and confidence scores when available.
- Whether text came from existing PDF text or OCR.
- Truncation status.
- Warnings.

## Resource limits

The service enforces:

- External archive root only.
- Path containment inside the selected archive.
- Common image formats and PDF only.
- Maximum 200 MB per asset.
- Maximum 20 pages per call.
- DPI clamped to 100–300.
- Maximum 200,000 output characters.

PDF pages with enough existing selectable text use `pypdf` text extraction instead of rasterization and OCR. Scanned or mostly image-only pages are rendered through PDFium and sent to RapidOCR.

## Evidence boundary

OCR output is document evidence. It is not:

- A PWLS mapping.
- An OSDU identifier.
- Proof that a curve or table exists in the archive.
- Authorization to import data.

The agent must retain the source path, page number, OCR source, confidence information, and truncation state in the inventory result.

## Document staging

Native PDF text and OCR results are staged as document evidence. The document probe detects likely well names from the archive path and text, classifies the document as mudlog, formation tops, core data, facies, pressure, or report, and records reviewable candidate lines with page numbers.

Candidates are not automatically written into `formation_tops`, facies, or core tables. They remain in `inventory_document_candidates` until a later review/approval step converts them into typed ClastOS records. This keeps a PDF from contaminating the active project with unverified well assignments.

## Operational policy

- Do not OCR every file during `start_archive_recon`.
- OCR only a selected PDF/image when search results justify the cost.
- Prefer existing PDF text when available.
- Use a higher DPI only for selected small-text pages.
- Use remote OCR or a vision model only as an explicit fallback after local OCR is insufficient.
- Never upload source documents to an LLM as part of the normal inventory path.
