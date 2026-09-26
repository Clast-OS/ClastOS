# ClastOS PWLS–OSDU Semantic Crosswalk and Universal Inventory

**Status:** Design decision and implementation plan. No implementation is included in this document.

## 1. Purpose

ClastOS must be able to investigate a user-provided archive, identify potentially useful files and data, explain the evidence, and propose an approval-gated load plan without asking an LLM to write a new database-wrangling script for every folder.

The semantic resolver already has a PWLS-centered implementation. The next step is to add OSDU as an explicit interoperability layer without allowing the agent to invent identifiers, business values, or mappings.

This document defines:

- The role of PWLS in ClastOS.
- The role of the OSDU ontology and OSDU reference data.
- The boundary between internal ClastOS concepts and external standards.
- The evidence and provenance required for every mapping.
- The inventory architecture that consumes the crosswalk.
- The implementation phases and acceptance criteria.
- The decisions still required before code is written.

## 2. Decisions

### Decision 1 — PWLS remains the ClastOS canonical layer

PWLS terminology remains the primary internal semantic vocabulary for measurement columns and log curves.

The existing ClastOS resolver already provides the following cascade:

1. Exact learned or seeded alias.
2. Normalized alias.
3. PWLS bridge through `pwls_curve_aliases` and `pwls_properties`.
4. Token heuristic over the PWLS property tree.
5. Unresolved result.

The current implementation is in `backend/services/measurement_resolver.py`. The PWLS seed is in `backend/database/seed_pwls/measurement_pwls_seed.py`. The family resolver is in `backend/services/curve_family.py`.

PWLS is the layer that knows how source mnemonics such as `DEN`, `RHOB`, `NPHI`, and vendor-specific variants relate to ClastOS measurement concepts.

### Decision 2 — OSDU is additive interoperability metadata

OSDU must not replace the ClastOS internal measurement code, PWLS property, unit, quality state, or project coverage model.

OSDU adds external meaning and exchange identity, especially for:

- Log curve business value.
- Log curve family.
- Log curve main family.
- Log curve type.
- Other OSDU entities when a precise ontology and reference-data source exist.

The internal canonical concept remains the join key. OSDU is an attached crosswalk, not a replacement taxonomy.

### Decision 3 — No OSDU identifier may be invented

An OSDU SRN is an external reference identifier. It may be emitted only when it exists in a pinned, authoritative OSDU reference-data source and the crosswalk is marked verified.

The following are forbidden:

- Constructing an SRN from a display label.
- Guessing an SRN from a similar OSDU entity.
- Treating a class name as a reference-data instance.
- Asking an LLM to invent a business-value identifier.
- Assigning an OSDU value merely because a source column resembles a PWLS property.

If the reference value is unavailable, the result must say that the OSDU mapping is unresolved or unavailable.

### Decision 4 — The linked OSDU ontology is not a complete business-value catalog

The linked OSDU ontology defines the relevant classes and properties, including:

- `LogCurveBusinessValue` as a reference-data class.
- `LogCurveFamily` as a reference-data class.
- `LogCurveMainFamily` as a reference-data class.
- `WellLog.LogCurveBusinessValueID` as the SRN of the log-curve business-value type.
- `WellLog.LogCurveFamilyID` as the SRN of the detailed geological physical quantity measured.
- `WellLog.LogCurveMainFamilyID` as the SRN of the broader geological physical quantity measured.
- `WellLog.LogCurveTypeID` as a log-curve type reference.

The ontology page and the inspected RDF source do not provide the authoritative project-local catalog of concrete business-value records and SRNs. Those records must come from a separately pinned OSDU reference-data source or an explicitly approved ClastOS-managed crosswalk.

The OSDU page reports ontology version 2.0, while the inspected RDF source reports version 1.0 in its version metadata. This discrepancy must be resolved by pinning a specific source revision and recording its checksum. Updating an unpinned `main` branch is not acceptable for production semantics.

### Decision 5 — Mapping must be evidence-based and reversible

Every semantic result must expose:

- The source column or curve.
- The matched internal ClastOS concept.
- The PWLS property and GUID, if available.
- The OSDU identifiers, if verified.
- The mapping method.
- The source and version of each vocabulary.
- The confidence or status.
- Any ambiguity or unresolved condition.

A recommendation must never hide a low-confidence mapping behind a clean-looking answer.

### Decision 6 — OSDU applies selectively by data type

OSDU log-curve fields must not be forced onto every file type.

- LAS and DLIS curve records may use the OSDU log-curve crosswalk.
- Pressure-point tables are not automatically log curves. They need a separate pressure-point or facility-measurement concept.
- Formation-top tables may relate to OSDU `GeologicalFormation`, but only when the source semantics and reference records are verified.
- PDFs are document assets. A PDF mention of a curve name does not create a curve record.
- Spreadsheets and reports should receive domain tags and provenance first, then be mapped to an OSDU entity only when a precise crosswalk exists.

## 3. Current ClastOS foundation

ClastOS already has useful building blocks for this capability.

### Archive reconnaissance

`backend/services/archive_intake/scan.py` performs a read-only, paginated folder walk and records path, extension, size, modification time, and extension histograms. It avoids reading large payloads by default.

`backend/services/archive_intake/recon.py` runs a background survey, hashes selected files, sweeps LAS headers, aggregates a compact per-well summary, and persists a summary under project metadata.

`backend/services/archive_intake/las_sweep.py` reads only the first portion of LAS files and extracts well metadata, depth range, units, and curve mnemonics without loading the full numeric data section.

`backend/services/dlis_inventory.py` inventories DLIS/LIS holdings without reading their bytes and defers deep parsing until a file is selected.

### Existing semantic and coverage services

`backend/services/measurement_resolver.py` already distinguishes exact, normalized, PWLS-bridge, token-heuristic, and unresolved matches.

`backend/services/curve_family.py` resolves ClastOS curve families from PWLS aliases and properties. It explicitly handles known PWLS defects rather than growing an uncontrolled parallel regex universe.

`backend/services/project_coverage.py` answers coverage questions from committed rollups and validity counts without scanning the full curve data table.

### Existing agent workflow

`docs/DB_INVESTIGATION_SKILLS.md` defines the intended chain:

- Reconnaissance.
- Deduplication.
- LAS/DLIS discovery.
- Curve and tabular inventory.
- Coverage and readiness.
- Interpretation context.
- Load manifest.
- Catalog publication.
- Approval-gated loading.

The seed skills and SOPs already establish the right product direction. The current gaps are primarily the dedicated implementations for tabular inventory, manifest generation, catalog publication, and some cross-tree/reconciliation operations.

## 4. PWLS and OSDU responsibilities

| Concern | PWLS / ClastOS | OSDU |
|---|---|---|
| Vendor mnemonic lookup | Primary | Not a replacement |
| Internal ClastOS measurement code | Canonical | Not canonical |
| Property and parent hierarchy | Primary semantic bridge | Separate interoperability concept |
| Unit normalization | ClastOS canonical unit | OSDU unit reference when explicitly mapped |
| Log curve business value | Derived from the resolved concept | External SRN reference |
| Detailed log curve family | PWLS/clastOS family | OSDU `LogCurveFamilyID` |
| Broad log curve family | ClastOS coverage family | OSDU `LogCurveMainFamilyID` |
| Formation identity | ClastOS project context | OSDU `GeologicalFormation` only when verified |
| Pressure-point semantics | ClastOS domain concept | No forced log-curve mapping |
| Document interpretation | ClastOS tags and provenance | No automatic curve identity from text |

## 5. Canonical crosswalk shape

The crosswalk is a versioned semantic registry. It is not a prompt and not a collection of LLM-generated labels.

Each crosswalk entry should contain conceptually the following fields:

| Field | Meaning |
|---|---|
| `clastos_measurement_code` | Stable internal concept used by ClastOS |
| `pwls_property_name` | PWLS property used for semantic resolution |
| `pwls_guid` | PWLS identifier when present |
| `canonical_unit` | ClastOS canonical unit |
| `osdu_business_value_srn` | Verified OSDU business-value SRN |
| `osdu_family_srn` | Verified OSDU detailed-family SRN |
| `osdu_main_family_srn` | Verified OSDU main-family SRN |
| `osdu_type_srn` | Verified OSDU type SRN when defined |
| `osdu_source` | Repository, catalog, or service providing the record |
| `osdu_source_version` | Pinned release or revision |
| `osdu_source_checksum` | Hash of the imported source artifact |
| `mapping_status` | Verified, candidate, ambiguous, unmapped, or source missing |
| `mapping_method` | Exact ID, reviewed label, PWLS bridge, or other explicit method |
| `mapping_evidence` | Source record, definition, and review reference |
| `scope` | Global, project, vendor, or file-specific |
| `notes` | Known limitations and non-equivalences |

The crosswalk must support both:

- A global reviewed mapping.
- A project-specific mapping learned from an explicit user confirmation.

A project-specific confirmation must not silently rewrite the global registry.

## 6. Mapping status rules

### Verified

All required identifiers exist in a pinned source and the mapping has passed a deterministic validation or an explicit domain review.

### Candidate

A likely mapping exists, but the source record, version, or semantic equivalence is not sufficiently pinned. The agent may show the candidate but must not present it as an OSDU fact.

### Ambiguous

More than one source or reference record could apply. The agent must show the alternatives and request review.

### Unmapped

The ClastOS/PWLS concept is known, but no OSDU crosswalk exists. The agent must return no OSDU identifier.

### Source missing

The crosswalk expects an OSDU reference record, but the authoritative source is unavailable or not pinned. The agent must not fabricate a replacement.

### User-confirmed

A user explicitly approved a mapping for a project. The record must retain the user confirmation and remain distinguishable from a standards-verified mapping.

## 7. Resolution flow

The inventory resolver should follow this order:

1. Read the raw source column, mnemonic, or curve name.
2. Apply the existing exact and normalized ClastOS/PWLS resolver.
3. Apply the existing PWLS bridge and family resolver.
4. If the result is a known ClastOS concept, look up the versioned crosswalk.
5. Return verified OSDU identifiers only when the crosswalk is verified.
6. Otherwise return the PWLS/ClastOS result with an explicit OSDU status.
7. If a token heuristic is the only evidence, label it as a candidate and do not attach OSDU identifiers.
8. If the user confirms a mapping, persist it as project-scoped and approval-audited.

The conceptual result for a source curve should be similar to:

- Source name
- ClastOS measurement
- PWLS property and GUID
- Canonical unit
- OSDU business-value status
- OSDU family status
- OSDU main-family status
- Evidence
- Review state

The exact transport shape should follow existing ClastOS tool contracts rather than introducing a second agent-only schema.

## 8. Inventory integration

The universal inventory should attach semantics at the correct level.

### File asset

The file record should contain:

- Path and source root.
- File type and fingerprint.
- Size and timestamps.
- Archive or container status.
- Available metadata.
- Probe status.
- Well and entity candidates.
- Domain tags.
- Duplicate group.
- Parser and ontology versions.

### LAS/DLIS curve record

The curve record should contain the PWLS/ClastOS resolution and optional OSDU crosswalk result. The OSDU data belongs to the curve record, not merely the file record.

### Table record

The table record should contain:

- Table or sheet name.
- Column names and types.
- Row estimate.
- Well, depth, time, pressure, and measurement candidates.
- Classification as core, pressure, tops, mudlog, CPI, production, or report-only.
- Interpretation provenance.

A pressure-point table must not be presented as a set of OSDU log curves merely because it contains a numeric depth column.

### Document record

The document record should contain:

- File metadata.
- Extracted text sample.
- Detected headings and terms.
- Mentioned wells, fields, formations, and measurements.
- OCR status.
- Document-level evidence.

A document mention is evidence for search and review, not proof that a corresponding curve or table exists.

## 9. Agent contract

The agent should receive fixed tools for:

- Starting and checking an archive inventory.
- Searching the inventory catalog.
- Inspecting one asset.
- Resolving a source column or curve through PWLS and OSDU.
- Recommending relevant assets.
- Building a load manifest.
- Requesting approval for import.

The agent must follow these rules:

1. Search the catalog before reading large files.
2. Use PWLS/ClastOS terminology for ordinary measurement resolution.
3. Show the evidence and source version for every mapping.
4. Say `unmapped` or `source_missing` instead of inventing an OSDU identifier.
5. Treat `token_guess` as a candidate, not an OSDU fact.
6. Use OSDU identifiers only for verified crosswalk entries.
7. Keep PDF, table, LAS, and DLIS semantics separate.
8. Build a load plan before writing anything to the project.
9. Require approval before loading or modifying project data.
10. Use remote NVIDIA models only for bounded deep inspection, not for the hot path of every file.

## 10. Source governance

The implementation must pin and record:

- ClastOS schema version.
- PWLS data version and source checksum.
- OSDU ontology revision and checksum.
- OSDU reference-data catalog/version and checksum.
- Crosswalk review owner.
- Parser and inventory-engine version.
- Time of scan.
- Source-root identity.
- Any project-specific overrides.

The OSDU ontology source currently presents a version discrepancy between the HTML page and the inspected RDF metadata. The production crosswalk must not use a moving `main` branch without recording the exact revision and artifact hash.

The OSDU ontology page states an Apache 2.0 license for the ontology. The license and usage terms for any separately imported OSDU reference-data catalog must be checked independently; the ontology license must not automatically be assumed to cover every reference-data source.

## 11. Implementation phases

### Phase 0 — Pin the semantic sources

- Select the authoritative PWLS release already used by ClastOS.
- Select the exact OSDU ontology revision.
- Select the authoritative OSDU reference-data catalog for log curve business values and families.
- Record licenses, versions, checksums, and source URLs.
- Resolve the ontology version discrepancy.
- Stop if no authoritative OSDU reference-data source is available; continue with PWLS-only ClastOS semantics rather than inventing SRNs.

### Phase 1 — Formalize the existing PWLS identity

- Expose the existing ClastOS measurement code, PWLS property, PWLS GUID, unit, and resolver method as one semantic concept.
- Preserve exact, normalized, PWLS bridge, token-heuristic, and unresolved statuses.
- Make project-specific learned aliases approval-audited.
- Do not change existing coverage behavior.

### Phase 2 — Import OSDU reference metadata

- Import only pinned reference records.
- Store OSDU identifiers and source provenance separately from ClastOS concepts.
- Validate uniqueness, required fields, and source membership.
- Mark records that have no equivalent ClastOS concept for later review.

### Phase 3 — Build the reviewed crosswalk

- Map known ClastOS/PWLS concepts to verified OSDU business values, families, main families, and types.
- Keep ambiguous mappings visible.
- Do not force mappings for pressure, tops, or documents into log-curve fields.
- Review the first crosswalk with a domain expert or the project owner.

### Phase 4 — Implement bounded inventory probes

- Keep the existing folder walk and LAS header sweep.
- Add cheap CSV/XLSX/Parquet schema probes.
- Add PDF metadata and text-sample probes.
- Add ZIP/container central-directory listing.
- Deep-parse only selected LAS/DLIS, tables, or documents.
- Persist a local catalog and compact summaries outside the LLM context.

### Phase 5 — Expose semantic search tools

- Add a semantic resolution tool that returns PWLS and OSDU status together.
- Add catalog search by well, format, measurement, domain, and evidence.
- Add recommendation and load-plan tools.
- Add explicit review states for ambiguous or user-confirmed mappings.
- Keep import tools separate and approval-gated.

### Phase 6 — Evaluate the agent behavior

Use held-out examples to verify that the agent:

- Finds density and neutron assets using PWLS evidence.
- Does not invent OSDU SRNs when reference data is missing.
- Separates table semantics from log-curve semantics.
- Reports ambiguous mappings instead of selecting silently.
- Produces a useful load plan without loading the full archive.
- Does not call a remote model for exact catalog searches.
- Preserves provenance through import.

## 12. Acceptance criteria

The design is ready for implementation when all of the following are true:

1. A source mnemonic can resolve to the existing ClastOS/PWLS concept without changing current coverage behavior.
2. A verified OSDU crosswalk can return exact, source-backed SRNs.
3. A missing OSDU reference record produces `unmapped` or `source_missing`, never an invented identifier.
4. A token heuristic cannot produce an OSDU claim.
5. Ambiguous crosswalk rows are visible and reviewable.
6. LAS/DLIS curves, pressure tables, formation-top tables, and PDFs retain separate semantic records.
7. Every inventory recommendation includes evidence and provenance.
8. The agent can search the catalog without reading full files or calling an LLM for every file.
9. Deep parsing and remote model calls are bounded, explicit, and cancellable.
10. Load plans remain separate from project writes and require approval.
11. PWLS and OSDU source versions and checksums are recorded with the project inventory.
12. The OSDU ontology and reference-data licenses are recorded separately.

## 13. Open decisions before implementation

1. Which OSDU reference-data catalog and release is authoritative for `LogCurveBusinessValue`, `LogCurveFamily`, and `LogCurveMainFamily`?
2. Should the first OSDU crosswalk cover only LAS/DLIS curves, or also tabular pressure, tops, and document entities?
3. Who approves project-specific mappings when the crosswalk is ambiguous?
4. Should ClastOS expose OSDU IDs in the current UI, or only in exports and catalog metadata?
5. What is the canonical policy when PWLS and OSDU describe different granularity levels?
6. Should the first release import a small reviewed crosswalk for density, neutron, gamma ray, sonic, resistivity, caliper, and pressure, or wait for a complete OSDU catalog?
7. What remote document service, if any, is permitted for on-demand OCR and semantic extraction?

Until these decisions are answered, ClastOS should use the existing PWLS resolver and return explicit OSDU `source_missing` or `unmapped` states. It should not fabricate external identifiers.

## 14. Implemented OSDU M27 synchronization

The implementation now pins OSDU Data Definitions release M27.0/v0.30.0 at commit `99f8fc88d8ad838b5738ac5ad92ac643538b5766`.

`backend/services/osdu_reference_data.py` imports these manifest families:

- `LogCurveBusinessValue`
- `LogCurveFamily`
- `LogCurveMainFamily`
- `LogCurveType`
- `PPFGCurveFamily`
- `PPFGCurveMainFamily`
- `PPFGCurveMnemonic`

The explicit project sync command is `backend/scripts/sync_osdu_reference_data.py`. Without a namespace, records remain template-only. With a namespace, the stored IDs are instantiated from the pinned templates.

The first reviewed crosswalk seeds only unambiguous PWLS-to-OSDU main-family relationships. Neutron porosity remains ambiguous between the OSDU `Neutron` and `Porosity` main families. OSDU business-value values are not assigned to physical measurements because `LogCurveBusinessValue` describes curve importance/use, not the measured property.

`backend/database/seed_pwls/reviewed_aliases.py` adds reviewed PWLS property-level mappings, not invented raw mnemonics. The source properties come from the checked-in `PWLS/properties.json` and `PWLS/curves.json` catalogs. The mappings are applied only when a source mnemonic already resolves to the reviewed PWLS property.

The Volve dry run imported 45,389 OSDU records and nine crosswalk rows. The PWLS-backed property mappings reduced PWLS-unmapped unique mnemonics from 204 to 169, increased verified PWLS property resolutions from 29 to 40, and added 24 reviewed property resolutions. OSDU output distinguishes `template_only`, `ambiguous`, `source_missing`, and `unresolved` instead of reporting one undifferentiated source-missing state.

## 15. Source references

- OSDU ontology browser: https://accenture.github.io/OSDU-Ontology/
- OSDU ontology RDF: https://raw.githubusercontent.com/Accenture/OSDU-Ontology/main/ttl/OSDU.ttl
- OSDU ontology repository: https://github.com/Accenture/OSDU-Ontology
- ClastOS PWLS seed: `backend/database/seed_pwls/measurement_pwls_seed.py`
- ClastOS checked-in PWLS properties: `PWLS/properties.json`
- ClastOS checked-in PWLS curve catalog: `PWLS/curves.json`
- ClastOS measurement resolver: `backend/services/measurement_resolver.py`
- ClastOS curve-family resolver: `backend/services/curve_family.py`
- ClastOS project coverage: `backend/services/project_coverage.py`
- ClastOS archive reconnaissance: `backend/services/archive_intake/`
- ClastOS database-investigation skills: `docs/DB_INVESTIGATION_SKILLS.md`
