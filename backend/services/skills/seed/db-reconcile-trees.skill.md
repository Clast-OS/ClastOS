---
id: db-reconcile-trees
name: Cross-tree reconciliation
track: recon
needs: [db-recon]
skip_when: The archive has a single folder layout.
uses_tools: []
next: [las-headers, dlis-channels]
---

# Cross-tree reconciliation

Goal: when two layouts hold the same field (e.g. a flat vendor dump plus a per-well tree), decide the canonical source per logical path.

## Ask the user

1. Which tree do they trust more (usually the well-oriented one)?
2. Confirm the sampling shortcut: equal size plus matching head/tail fingerprints counts as mirrored; full checksums only on dispute.

## Do

- Pair files across trees by well and logical name.
- Classify each pair: mirrored, size-mismatch, content-mismatch, present-in-one-tree.
- Mark mismatches and one-tree-only files for review, never auto-resolve.

## Record

- Reconciliation table with per-pair verdict.
- Canonical source per logical path for `load-manifest`.
