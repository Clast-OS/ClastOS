---
id: load-to-clastos
name: Load into ClastOS
track: handoff
needs: [load-manifest, catalog-publish]
skip_when: The manifest scope is already committed to the ClastOS project.
uses_tools: [store_vault_file, analyze_las, analyze_dlis, resolve_columns, commit_log, commit_import, learn_alias, list_wells]
next: []
---

# Load into ClastOS

Goal: move the manifest's P1 scope through the ClastOS import pipeline into project datasets. This is the only skill that writes to the project.

## Do, per manifest file and in order

1. `store_vault_file` — archive the original bytes into the vault first.
2. `analyze_las` (LAS) or `analyze_dlis` (DLIS) — preview parse; surface the null summary and alias proposals. For DLIS pick the logical file and frame with the user first (`inventory_dlis_holdings` scopes holdings per well).
3. `resolve_columns` — map mnemonics via PWLS; propose `learn_alias` only for user-confirmed mappings (approval-gated).
4. `commit_log` for log curves (LAS or DLIS, passing the chosen logical file/frame) or `commit_import` for tabular/XLSX — commit after user confirmation (approval-gated, one file or one well at a time).
5. `list_wells` — verify the well tree shows the new datasets.

## Rules

- Vault first, database second — never the reverse.
- Nothing commits without explicit user confirmation per the import pipeline.
- Alias learning is user-confirmed; never invent mnemonics.
- DLIS loads like LAS: `analyze_dlis` (chosen logical file/frame) feeds the
  same resolve-and-commit path. DLIS-only wells are loadable — never park
  them as exceptions.
- Report per file: committed, blocked (with reason), or deferred to exceptions.
