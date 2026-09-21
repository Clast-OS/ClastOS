---
id: las-headers
name: LAS header survey
track: inventory
needs: [db-recon]
skip_when: The archive contains no LAS files.
uses_tools: [analyze_las, list_vault_files]
next: [curve-inventory, tabular-inventory]
---

# LAS header survey

Goal: parse every LAS header without loading curve data. Cheap, fast, high-signal.

## Do

- For each LAS file run `analyze_las` on its vault copy (store first with `store_vault_file` if not yet in the vault).
- Collect per file: well name, start/stop/step, null value, unit system, curve count, tool strings.
- Flag non-standard headers: missing sections, odd nulls (anything but -999.25), unit mismatches, time-indexed MWD logs.

## Record

- Header table plus a flagged list of non-standard files with reasons.
- Well-name variants that need aliasing later (feeds `load-to-clastos` column resolution).

## Do not

- Commit any curve data. This skill previews only.
