import type { ZoneSlot } from '../types/zoneTypes'

export const DEFAULT_PALETTE = [
  '#E74C3C', '#E67E22', '#F1C40F', '#2ECC71', '#1ABC9C',
  '#3498DB', '#9B59B6', '#34495E', '#E91E63', '#00BCD4',
  '#8BC34A', '#FF5722', '#607D8B', '#795548', '#9C27B0',
]

export function resolveSlotColor(slot: ZoneSlot, index: number): string {
  if (slot.color) return slot.color
  return DEFAULT_PALETTE[index % DEFAULT_PALETTE.length]
}

export function hexToPIXI(hex: string): number {
  const clean = hex.replace('#', '')
  return parseInt(clean, 16)
}

function clamp(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)))
}

export function resolveSubzoneColor(parentColor: string, index: number): string {
  const clean = parentColor.replace('#', '')
  const r = parseInt(clean.slice(0, 2), 16)
  const g = parseInt(clean.slice(2, 4), 16)
  const b = parseInt(clean.slice(4, 6), 16)
  const factor = 0.75 - index * 0.04
  const nr = clamp(r * factor)
  const ng = clamp(g * factor)
  const nb = clamp(b * factor)
  return `#${nr.toString(16).padStart(2, '0')}${ng.toString(16).padStart(2, '0')}${nb.toString(16).padStart(2, '0')}`
}
