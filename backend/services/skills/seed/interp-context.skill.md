---
id: interp-context
name: Interpretation context
track: readiness
needs: [coverage-matrix]
skip_when: No tops, mudlogs, stratigraphy, or coordinates exist in the archive.
uses_tools: []
next: [catalog-publish]
---

# Interpretation context

Goal: collect the human geology around the numbers — tops, mudlogs, zonation, coordinates — and the caveats that travel with them.

## Do

- Extract formation picks (well, formation, top/base, MD/TVD, source document) into one table.
- Note mudlog coverage per well and any ready-made zonation intervals.
- Record coordinates where available and their reference system.
- Write down every caveat found so far: partial curves, missing tools per well, unverified picks, unit doubts.

## Record

- Tops table, zonation intervals, coordinates, and a numbered caveat list.
- Caveats are first-class output: they ship inside `catalog-publish`, never as chat-only warnings.
