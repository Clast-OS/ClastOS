import { useCallback } from 'react'
import type { ZoneSlot, ZoneEditOp } from '../types/zoneTypes'
import { buildResizeBoundaryOp, buildRenameOp, buildRecolorOp } from '../trackTypes/zonesTrackGestures'

const EPS = 0.1

export interface LinkedBoundaryActions {
  editTop: (slotId: string, newMd: number) => ZoneEditOp[]
  editBase: (slotId: string, newMd: number) => ZoneEditOp[]
  editName: (slotId: string, name: string | null) => ZoneEditOp[]
  editColor: (slotId: string, color: string) => ZoneEditOp[]
}

export function useLinkedBoundaries(slots: ZoneSlot[]): LinkedBoundaryActions {
  const sorted = [...slots].filter((s) => !s.parent_slot_id).sort((a, b) => a.top_md - b.top_md)

  const editTop = useCallback((slotId: string, newMd: number): ZoneEditOp[] => {
    const idx = sorted.findIndex((s) => s.id === slotId)
    if (idx <= 0) return []  // can't edit envelope top
    const above = sorted[idx - 1]
    const slot = sorted[idx]
    const clamped = Math.max(above.top_md + EPS, Math.min(slot.base_md - EPS, newMd))
    return [buildResizeBoundaryOp(above.id, slot.id, clamped)]
  }, [sorted])

  const editBase = useCallback((slotId: string, newMd: number): ZoneEditOp[] => {
    const idx = sorted.findIndex((s) => s.id === slotId)
    if (idx < 0 || idx >= sorted.length - 1) return []  // can't edit envelope base
    const slot = sorted[idx]
    const below = sorted[idx + 1]
    const clamped = Math.max(slot.top_md + EPS, Math.min(below.base_md - EPS, newMd))
    return [buildResizeBoundaryOp(slot.id, below.id, clamped)]
  }, [sorted])

  const editName = useCallback((slotId: string, name: string | null): ZoneEditOp[] => {
    return [buildRenameOp(slotId, name)]
  }, [])

  const editColor = useCallback((slotId: string, color: string): ZoneEditOp[] => {
    return [buildRecolorOp(slotId, color)]
  }, [])

  return { editTop, editBase, editName, editColor }
}
