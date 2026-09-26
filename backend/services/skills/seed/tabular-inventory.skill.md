---
id: tabular-inventory
name: Tabular data survey
track: inventory
needs: [db-recon]
skip_when: The archive holds no CSV/XLSX tabular data (core, CPI, pressure, mudlog).
uses_tools: [search_inventory, probe_table, resolve_inventory_semantics]
next: [coverage-matrix, interp-context]
---

# Tabular data survey

Goal: catalog spreadsheets and CSVs — core, CPI interpretations, pressure tests, mudlogs — without loading them into ClastOS yet.

## Do

- Per file record: sheet/table names, column headers, row counts, key columns (well, depth, sample id).
- Classify each table: core, interpreted (PHIT/SW/perm), pressure, mudlog, report-only.
- Flag interpreted columns as ML-label candidates and note their provenance file.

## Record

- Table catalog with classification and key columns.
- Interpreted columns feed `interp-context`; loadable tables feed `load-manifest` as P2.
