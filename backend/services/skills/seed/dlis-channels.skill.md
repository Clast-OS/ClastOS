---
id: dlis-channels
name: DLIS channel survey
track: inventory
needs: [db-recon]
skip_when: The archive contains no DLIS/LIS files.
uses_tools: [list_vault_files, inventory_dlis_holdings, analyze_dlis]
next: [coverage-matrix, curve-inventory]
---

# DLIS channel survey

Goal: scope DLIS holdings per well, then parse real channels into the
same families `curve-inventory` uses, so LAS and DLIS merge in the
coverage matrix.

## Ask the user

1. Which well does each DLIS file belong to (filename hints are a starting
   point, your input is the verdict)?
2. Which logical file and frame matter per file (a DLIS file may hold
   several — `analyze_dlis` lists them all, you pick one frame to load)?

## Do

- Call `inventory_dlis_holdings` with filename-derived hints plus the
  user's well/family input to scope the work first.
- Per file run `analyze_dlis` on its vault copy (store first with
  `store_vault_file` if not yet in the vault); choose the logical file
  and frame with the user (D-028: show all, let the user choose).
- Collect per frame: channels, units, depth range, null summary.
- Map channels to families; keep the DLIS-only families (often the only
  source for shear sonic or imaging).
- Note depth-range disagreements between DLIS and sibling LAS for the
  same well.

## Record

- Channel table mirroring the curve-inventory columns plus source frame.
- DLIS depth ranges per well for `coverage-matrix`.
- The chosen logical-file/frame per file — `load-to-clastos` needs it.
