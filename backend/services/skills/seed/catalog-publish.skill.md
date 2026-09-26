---
id: catalog-publish
name: Publish data catalog
track: handoff
needs: [load-manifest]
skip_when: A current catalog with entry points, conventions, and caveats already exists.
uses_tools: [get_inventory_manifest]
next: [load-to-clastos]
---

# Publish data catalog

Goal: write the machine-readable handoff so any future session starts from the catalog, never from a re-scan.

## Do

- Write `catalog.json` next to the staged data with: entry points (paths plus one-line descriptions), conventions (well naming, depth reference, null value, quality flags), known caveats (numbered, from `interp-context`).
- Keep every path stable after publishing; the catalog promises locations.
- Record rebuild commands for each upstream artifact so the catalog can be refreshed after archive changes.

## Record

- The catalog file itself, validated as JSON before finishing.

## Rule

If a future agent needs anything not reachable from the catalog, the catalog is incomplete — extend it, do not work around it.
