import type { Well } from '../../../project-browser/types'

/**
 * Mnemonic → measurement resolution for the Train features picker.
 *
 * Wells often use different mnemonics for the same physical log (GR here,
 * GR_1 there). Training features must name the measurement once
 * (`gamma_ray`) — listing each mnemonic (`GR, GR_1`) demands one dataset
 * holding both, which no well satisfies. These pure helpers resolve the
 * canonical measurement from the project inventory so the picker offers
 * portable names and can repair stale mnemonic picks.
 */

/** Curve-name (lowercased) → measurement, first non-empty win. */
export function buildInventoryMeasurementMap(wells: Well[], scopedWellIds: string[]): Map<string, string> {
  const scoped = new Set(scopedWellIds.map((id) => id.toLowerCase()))
  const map = new Map<string, string>()
  for (const well of wells) {
    if (scoped.size > 0 && !scoped.has(well.well_id.toLowerCase())) continue
    for (const dataset of well.datasets) {
      for (const curve of dataset.curves) {
        const measurement = (curve.measurement ?? '').trim()
        if (!measurement) continue
        const key = curve.name.trim().toLowerCase()
        if (key && !map.has(key)) map.set(key, measurement)
      }
    }
  }
  return map
}

/**
 * Resolve the measurement for a picked name. Direct inventory hit first;
 * versioned mnemonics (`GR_1`, `NPHI_2`) fall back to the base name (`GR`).
 * Returns null when the name is already a measurement or unknown.
 */
export function measurementForName(inventory: Map<string, string>, name: string): string | null {
  const lower = name.trim().toLowerCase()
  if (!lower) return null
  const direct = inventory.get(lower)
  if (direct) return direct
  const stripped = lower.replace(/_\d+$/, '')
  if (stripped !== lower) {
    const base = inventory.get(stripped)
    if (base) return base
  }
  return null
}

/**
 * Rewrite mnemonic features to their measurement names, deduplicated.
 * Values already naming a measurement (or unknown) pass through untouched.
 */
export function repairFeaturesToMeasurements(
  features: string[],
  inventory: Map<string, string>,
): { repaired: string[]; changed: boolean } {
  const seen = new Set<string>()
  const repaired: string[] = []
  let changed = false
  for (const feature of features) {
    const measurement = measurementForName(inventory, feature)
    const next = measurement ?? feature
    if (measurement && measurement.toLowerCase() !== feature.trim().toLowerCase()) changed = true
    const key = next.trim().toLowerCase()
    if (!key || seen.has(key)) {
      if (seen.has(key)) changed = true
      continue
    }
    seen.add(key)
    repaired.push(next.trim())
  }
  return { repaired, changed }
}
