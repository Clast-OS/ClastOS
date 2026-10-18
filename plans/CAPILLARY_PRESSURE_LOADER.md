# Capillary Pressure Loader — Implementation Plan

Status: IMPLEMENTED (Phases 1-5 + frontend scaffold for 6/7). Owner: TBD. Follows ClastOS conventions (AGENTS.md, Product Bible).

## Goal
A "smart" capillary pressure loader that accepts **any file type** (Excel, txt, csv, pdf —
including scanned PDFs via the existing RapidOCR service) and **focuses on measurement
type** (MICP / Porous Plate / Centrifuge). Parsed results become a first-class dataset
type in ClastOS: a dedicated visualizer (plot + workflow node) shows raw data + plots,
and sample porosity/permeability are published as depth-indexed 1D curves on the well canvas.

## Locked decisions (from grilling)
- Measurement types v1: MICP, Porous Plate, Centrifuge.
- Detection: auto-detect with manual override for the **first sample only**; remaining
  samples in a multi-sample file parse automatically using the confirmed mapping.
- Multi-sample files split into one dataset per sample.
- Canonical data model: sample metadata + Pc/Sw curve + raw table (preserves original columns).
- Visualizer: full review UI (Pc vs Sw, pore-throat distribution, J-function, height above FWL, raw table) — registered Plot **and** workflow node.
- Porosity/permeability published as derived 1D curves at sample depth on the well canvas.
- Storage: new DuckDB tables `cp_datasets`, `cp_samples`, `cp_points` (project-scoped).
- Upload: dedicated "Import Capillary Pressure" action reusing the import wizard.
- Post-import: editable column mapping + re-parse.
- OCR: reuse `services/ocr.py` (RapidOCR) for scanned PDFs.
- Tests: unit (parser) + integration (endpoint) + frontend component.

## Architecture (follows existing patterns)

### Backend
- New loader module: `backend/loaders/capillary_pressure_parser.py` (pure parsing, no DB/FastAPI).
  - Dispatcher by extension: `.xlsx/.xls` -> openpyxl; `.csv/.txt` -> csv/text; `.pdf` -> pymupdf text, OCR fallback via `services/ocr.py`.
  - Returns a `ParseResult` dict: `{ measurement_type, confidence, samples: [ { metadata, columns, raw_rows, curve_points } ] }`.
- Detection module: `backend/loaders/cp_detection.py` — keyword/column heuristics per measurement type; per-sample first-sample confirmation.
- Service: `backend/services/capillary_pressure_service.py` — orchestrates parse, persist, derive 1D curves, link to well/dataset.
- API: `backend/api/capillary_pressure.py` (or extend `loading_routes`) with endpoints:
  - `POST /capillary/analyze` — parse + detect, return preview (first sample + mapping).
  - `POST /capillary/confirm` — confirm first-sample mapping; parse rest.
  - `POST /capillary/commit` — persist datasets/samples/points; derive curves; link to well.
  - `GET /capillary/{dataset_id}` — fetch.
  - `PUT /capillary/{dataset_id}/mapping` — edit mapping + re-parse.
- Register router in `backend/api/registry.py`.

### DuckDB schema (new tables)
- `cp_datasets` (dataset_id, project_id, well_id, name, measurement_type, source_file, created_at, metadata_json)
- `cp_samples` (sample_id, dataset_id, sample_name, depth_m, porosity, permeability_md, pore_volume_cm3, bulk_volume_cm3, fluid_props_json, rock_props_json, raw_columns_json)
- `cp_points` (sample_id, point_index, pc, sw, raw_json)  -- Pc in psi (canonical) + original
- `cp_derived_curves` (links sample -> curve_id for porosity/permeability 1D curves)

### Frontend
- New feature: `src/renderer/features/capillary-pressure/` with plotRegistration (type `capillary_pressure`), component, properties panel.
- Register in `src/renderer/features/index.ts` PLOT_REGISTRY (Analysis group) AND as workflow node.
- Import entry: "Import Capillary Pressure" action in import wizard / toolbar.
- Visualizer views: tabs for Pc vs Sw, pore-throat distribution, J-function, height above FWL, raw table; sample selector for multi-sample.
- Well canvas integration: on commit, create 1D curves (porosity, permeability) at sample depths (reuse existing curve creation service).

### Detection strategy
1. File extension + content sniff.
2. For each candidate sample, score measurement type by column headers / keywords:
   - MICP: "mercury", "intrusion", "psia", "pore diameter", "Hg"
   - Porous plate: "porous plate", step #, "produced volume", equilibration
   - Centrifuge: "rpm", "centrifugal", "r_top"/"r_bottom", produced volume
3. Present top candidate + confidence for first sample; user confirms or overrides.
4. Apply confirmed mapping to all remaining samples in file.

### OCR fallback
- If PDF text extraction yields < TEXT_PAGE_THRESHOLD chars per page, call `services/ocr.py` (RapidOCR) on rendered page images.

### Units canonicalization
- Canonical Pc: psi; Sw: fraction; pore radius: µm; depth: m. Store original units in raw. Convert on parse using known factors. User can override units in mapping editor.

### Multi-sample handling
- Excel: each sheet or a "sample" column -> one sample per group.
- PDF (CoreLab): one sample per page block ("Sample Identification :").
- CSV/TXT: if a sample-id column exists, group by it; else single sample.

## Phases
1. Backend parser + detection (unit tests) for csv/txt/xlsx.
2. PDF text + OCR fallback.
3. DuckDB schema + service + endpoints.
4. Frontend plot registration + visualizer (raw table + Pc vs Sw).
5. Derived 1D curves -> well canvas.
6. Editable mapping + re-parse.
7. Full plot set (pore throat, J-function, height above FWL).
8. Tests + docs.

## Open questions (to resolve during implementation)
- Exact DuckDB migration approach (existing schema versioning?).
- Whether capillary datasets should be project-scoped only or also well-scoped (Product Bible).
- Curve creation API for derived 1D curves (reuse which service?).
- Frontend state management: new Zustand store vs reuse loading store.
- Performance for "unlimited" file size: streaming/chunking strategy for huge PDFs.

## Risks
- PDF table extraction (cell-per-line) is fragile; needs per-vendor parsers (CoreLab, etc.).
- Unit ambiguity; mitigation: editable mapping.
- OCR quality on scanned lab reports.

## Next step
Confirm plan, then start Phase 1 (backend parser + detection) with unit tests.