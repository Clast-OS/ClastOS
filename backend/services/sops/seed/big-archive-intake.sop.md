---
id: big-archive-intake
aliases: [/big-intake, /big intake, /bulk intake]
intent: investigate_large_archive
allowed_skills: [db-recon, db-dedup, las-headers, curve-inventory, coverage-matrix, load-manifest, catalog-publish, load-to-clastos]
---

# Big archive intake

Steering wheel for huge external archives (GBs, hundreds of files) in a
dedicated thread. The agent runs the bulk scan itself — paginated
`scan_archive`, batched `hash_archive_files`, batched `sweep_las_headers`
— so the user only supplies the archive path and answers scoping
questions. No user-run scripts, no pasted listings.

Extra stages (`db-reconcile-trees`, `dlis-channels`, `tabular-inventory`,
`interp-context`) pull in ad-hoc via `get_skill` when the archive needs
them; `skip_when` on each skill decides at runtime.
