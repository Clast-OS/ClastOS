---
id: las-headers
name: LAS header survey
track: inventory
needs: [db-recon]
skip_when: The archive contains no LAS files.
uses_tools: [sweep_las_headers, analyze_las, list_vault_files]
next: [curve-inventory, tabular-inventory]
---

# LAS header survey

Goal: parse every LAS header without loading curve data. Cheap, fast, high-signal.

## Agent-executed path (big archives)

Call `sweep_las_headers` in batches over the archive LAS files (max 25
per call; follow `remaining` until exhausted). Collect well name,
start/stop/step, null value, unit system, and curve list per file from
the tool output.

## Vault path (files already staged)

- For each LAS file run `analyze_las` on its vault copy (store first with `store_vault_file` if not yet in the vault).
- Collect per file: well name, start/stop/step, null value, unit system, curve count, tool strings.
- Flag non-standard headers: missing sections, odd nulls (anything but -999.25), unit mismatches, time-indexed MWD logs.

## Record

- Header table plus a flagged list of non-standard files with reasons.
- Well-name variants that need aliasing later (feeds `load-to-clastos` column resolution).

## Do not

- Commit any curve data. This skill previews only.
