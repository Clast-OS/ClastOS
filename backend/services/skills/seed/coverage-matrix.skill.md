---
id: coverage-matrix
name: Coverage and readiness matrix
track: readiness
needs: [curve-inventory]
skip_when: A current well-by-measurement coverage matrix already exists.
uses_tools: [list_wells, list_curves, inventory_dlis_holdings]
next: [load-manifest, interp-context]
---

# Coverage and readiness matrix

Goal: answer "what can we actually do with each well?" — well by measurement/discipline coverage plus a completeness score.

## Do

- Build the well-by-family matrix from the curve and DLIS inventories (merge on family, not mnemonic).
- Prefer measured DLIS coverage from `analyze_dlis` where parsed; unparsed
  holdings count as declared, not measured (`source: dlis_holdings`).
- Score each well 0-100% on log-suite completeness for the target use (state the target: quicklook, full eval, ML training).
- Mark blockers per well: missing GR baseline, no density-neutron pair, partial intervals, single-source families.

## Record

- Matrix plus per-well score and blocker list.
- Wells below threshold go to `load-manifest` exceptions, not silently dropped.

## Do not

- Downgrade a well for missing data the target use does not need.
