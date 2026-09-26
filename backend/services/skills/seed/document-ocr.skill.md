---
id: document-ocr
name: Local document OCR
track: inventory
needs: [db-recon]
skip_when: No selected PDF or image needs text extraction.
uses_tools: [ocr_status, ocr_asset]
next: [interp-context, load-manifest]
---

# Local document OCR

Goal: extract text from a selected scanned PDF or image locally without sending the source document to an LLM or remote OCR service.

## Do

- Call `ocr_status` before the first OCR request.
- Use `ocr_asset` only for a selected PDF or image from the archive.
- Keep the default page and DPI limits unless the user explicitly asks for more.
- Preserve page numbers, OCR blocks, scores, source type, and truncation status.
- Use extracted text as search/document evidence, not as proof of a log-curve identity.

## Record

- OCR backend and model identity.
- Pages processed and pages skipped.
- Text length and truncation status.
- Any unavailable dependency or unreadable page.
- The document evidence used for recommendations.

## Do not

- OCR every PDF during archive reconnaissance.
- Upload source files to a remote model.
- Treat OCR confidence as a PWLS or OSDU mapping.
- Use OCR output to authorize an import or destructive action.
