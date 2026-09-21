---
id: db-recon
name: Archive reconnaissance
track: recon
needs: []
skip_when: A file inventory of the archive already exists and is current.
uses_tools: [scan_archive]
next: [db-dedup, db-reconcile-trees, las-headers]
---

# Archive reconnaissance

Goal: map an unknown archive before touching anything. Read-only.

## Agent-executed path (big archives)

1. Call `start_archive_recon` exactly once on the Archive root given in
   this turn. A repeat call returns the active session — never start two.
   The survey (walk, hash, LAS sweep, per-well summary) runs in background.
2. Wait in one call with `wait_recon_status` (no polling loop), then report
   the per-well summary. Never page file rows yourself.
3. If two layouts appear, hand off to `db-reconcile-trees` before anything else.

## Ask the user (small archives, or if scanning is unavailable)

1. Archive root path and approximate size.
2. Is there one folder layout or several (e.g. per-well tree plus a flat dump)?
3. Any index files already present (inventories, manifests, catalogs)?

## Do

- Get a file listing grouped by extension with counts and total bytes per group.
- Note well-oriented folders (one folder per well) versus flat or vendor trees.
- Record storage red flags: zip archives, nested archives, mixed depth units in names.

## Record

- Extension histogram, total file count and bytes, layout sketch (one paragraph).
- Whether a second tree exists — if yes, hand off to `db-reconcile-trees`.

## Do not

- Copy, convert, or load any data yet. No writes to the ClastOS project.
