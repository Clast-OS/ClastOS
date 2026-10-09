import { getIntentVocabulary } from '../../../inventory-intent/api'
import type { ScopeRequirement } from '../contracts/scopeV1'
import { uniqueRequirements } from './scopeRequirementHints'

/**
 * How many archive measurements an empty connected Scope auto-seeds at most.
 * Bounded: every requirement costs one oracle-universe fetch, and the widest
 * held curves cover the QC/ML pool. Users can add more by hand afterwards.
 */
export const MAX_AUTO_SEEDED_MEASUREMENTS = 16

/**
 * Requirements derived from live project data — what this archive actually
 * holds, widest-held first. Generic downstream nodes (QC Audit, ML) declare
 * no priors, so a freshly connected Scope seeds itself from the inventory
 * instead of demanding typed input. Never hardcoded.
 */
export async function fetchArchiveMeasurementRequirements(): Promise<ScopeRequirement[]> {
  const vocabulary = await getIntentVocabulary()
  const held = (vocabulary?.archive_measurements ?? [])
    .filter((item) => typeof item?.code === 'string' && item.code.trim())
    .sort((left, right) => (right.wells ?? 0) - (left.wells ?? 0))
    .slice(0, MAX_AUTO_SEEDED_MEASUREMENTS)
  return uniqueRequirements(
    held.map((item) => {
      const value = item.code.trim()
      return {
        axis: value.includes('_') ? 'measurement' : 'mnemonic',
        value,
        source: 'manual_override',
      } as ScopeRequirement
    }),
  )
}
