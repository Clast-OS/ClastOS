---
id: dlis-channels
name: DLIS channel survey
track: inventory
needs: [db-recon]
skip_when: The archive contains no DLIS/LIS files.
uses_tools: [list_vault_files]
next: [coverage-matrix, curve-inventory]
---

# DLIS channel survey

Goal: catalog DLIS channels and map them to the same families `curve-inventory` uses, so LAS and DLIS merge in the coverage matrix.

## Ask the user

1. Which DLIS files matter (frames of interest)? Full physical-file scans are slow — scope first.
2. Tool-string or channel-name mapping hints where naming is vendor-specific.

## Do

- List frames, channels, units, and depth ranges per file.
- Map channels to families; keep the DLIS-only families (often the only source for shear sonic or imaging).
- Note depth-range disagreements between DLIS and sibling LAS for the same well.

## Record

- Channel table mirroring the curve-inventory columns plus source frame.
- DLIS-only depth ranges per well for `coverage-matrix`.
