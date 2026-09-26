---
id: load-manifest
name: Canonical load manifest
track: readiness
needs: [coverage-matrix]
skip_when: A current canonical manifest with priorities and exceptions exists.
uses_tools: [build_inventory_load_plan, get_inventory_manifest]
next: [catalog-publish, load-to-clastos]
---

# Canonical load manifest

Goal: one preferred source file per logical path, with priorities and a reviewable exceptions list.

## Do

- Pick one canonical file per well and measurement using coverage winners and the dedup/reconciliation verdicts.
- Assign priorities: P1 ingest now (wireline/borehole measurements), P2 link and load on demand (documents, SEG-Y, reference), P3 metadata only.
- List everything excluded with a reason — exceptions are data, not leftovers.

## Record

- Manifest rows: well, measurement, canonical path, priority, alternate source if any.
- Exceptions list ordered by impact for user review.

## Rule

No well or curve is dropped silently. If it is not in the manifest, it is in the exceptions with a reason.
