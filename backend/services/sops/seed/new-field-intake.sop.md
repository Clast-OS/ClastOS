---
id: new-field-intake
aliases: [/new field, /intake]
intent: investigate_new_database
allowed_skills: [db-recon, db-dedup, db-reconcile-trees, las-headers, curve-inventory, dlis-channels, tabular-inventory, document-ocr, coverage-matrix, load-manifest, interp-context, catalog-publish, load-to-clastos]
---

# New field intake

Steering wheel for investigating a new external database and loading it
into ClastOS. Work the skills in order; each skill's `skip_when` decides
whether it runs for this archive, so LAS-only, DLIS-only, and tabular-only
archives naturally skip what does not apply.

Only `load-to-clastos` writes to the project. Everything before it is
read-only investigation. Nothing drops silently: exclusions land in the
load-manifest exceptions with a reason.
