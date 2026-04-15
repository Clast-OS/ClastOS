import { DEFAULT_PALETTE } from '../trackTypes/zonesSlotColors'

export interface SlotSpec {
  top_md: number
  base_md: number
  zone_name: string
  color: string
}

/**
 * Given an envelope and a sorted list of split points, produce N+1 named slots.
 * Each slot gets zone_1...zone_N names and cycles through DEFAULT_PALETTE.
 */
export function partitionSlots(
  envelopeTop: number,
  envelopeBase: number,
  splitMds: number[],
): SlotSpec[] {
  const sorted = [...splitMds].filter((m) => m > envelopeTop && m < envelopeBase).sort((a, b) => a - b)
  const boundaries = [envelopeTop, ...sorted, envelopeBase]
  return boundaries.slice(0, -1).map((top, i) => ({
    top_md: top,
    base_md: boundaries[i + 1],
    zone_name: `zone_${i + 1}`,
    color: DEFAULT_PALETTE[i % DEFAULT_PALETTE.length],
  }))
}
