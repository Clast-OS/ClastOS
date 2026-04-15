import type { ZoneSlot } from '../types/zoneTypes'

export interface ZoneHitResult {
  kind: 'slot' | 'boundary' | 'empty'
  slotId?: string
  boundaryAboveSlotId?: string
  boundaryBelowSlotId?: string
  isTopBoundary?: boolean
  isBaseBoundary?: boolean
}

export function hitTestZonesTrack(
  slots: ZoneSlot[],
  localY: number,
  depthFrom: number,
  pixelsPerUnit: number,
  boundaryPixelThreshold = 6,
): ZoneHitResult {
  const topLevel = slots.filter((s) => s.parent_slot_id === null)
    .sort((a, b) => a.top_md - b.top_md)

  for (let i = 0; i < topLevel.length; i++) {
    const slot = topLevel[i]
    const y1 = (slot.top_md - depthFrom) * pixelsPerUnit
    const y2 = (slot.base_md - depthFrom) * pixelsPerUnit

    if (Math.abs(localY - y1) <= boundaryPixelThreshold) {
      return {
        kind: 'boundary',
        boundaryAboveSlotId: topLevel[i - 1]?.id,
        boundaryBelowSlotId: slot.id,
        isTopBoundary: i === 0,
      }
    }
    if (Math.abs(localY - y2) <= boundaryPixelThreshold) {
      return {
        kind: 'boundary',
        boundaryAboveSlotId: slot.id,
        boundaryBelowSlotId: topLevel[i + 1]?.id,
        isBaseBoundary: i === topLevel.length - 1,
      }
    }
    if (localY >= y1 && localY <= y2) {
      return { kind: 'slot', slotId: slot.id }
    }
  }
  return { kind: 'empty' }
}

export function pixelsToDelta(pixels: number, pixelsPerUnit: number): number {
  return pixels / pixelsPerUnit
}

export function snapMd(
  md: number,
  snapTargets: number[],
  snapThresholdPixels: number,
  pixelsPerUnit: number,
): number {
  const threshold = snapThresholdPixels / pixelsPerUnit
  for (const target of snapTargets) {
    if (Math.abs(md - target) <= threshold) return target
  }
  return md
}
