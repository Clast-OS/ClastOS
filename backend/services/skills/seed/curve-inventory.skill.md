---
id: curve-inventory
name: Per-curve inventory
track: inventory
needs: [las-headers]
skip_when: No LAS files and no staged tabular curves exist.
uses_tools: [resolve_columns, browse_pwls, read_curve_data]
next: [coverage-matrix, tabular-inventory]
---

# Per-curve inventory

Goal: one row per curve — mnemonic, family, units, null, depth range, percent valid, usable flag.

## Do

- Map each mnemonic to a family (GR, DENSITY, NEUTRON, SONIC, RESISTIVITY, CALIPER, PE, …) with `resolve_columns`; browse PWLS with `browse_pwls` for unknowns.
- Compute percent valid against the header null; mark `usable` when coverage is meaningful (PINN used >= 5% valid).
- Record depth range and sample interval per curve.

## Record

- Curve table: file, well, mnemonic, family, unit, null, top/base, pct_valid, usable.
- Unmapped mnemonics as alias candidates for `load-to-clastos`.

## Do not

- Interpret the curves. Families are labels, not geology.
