import { useRef, useCallback } from 'react'
import type { ZonesTrack } from './zonesTrackModel'
import type { ZoneEditOp } from '../types/zoneTypes'
import { hitTestZonesTrack } from './zonesTrackHitTest'
import { buildSplitOp, buildResizeBoundaryOp } from './zonesTrackGestures'

interface DragState {
  active: boolean
  topSlotId: string | null
  bottomSlotId: string | null
  startY: number
}

export function useZonesTrackInteraction(
  track: ZonesTrack,
  depthFrom: number,
  pixelsPerUnit: number,
  onEdit: (ops: ZoneEditOp[], base_seq: number) => Promise<void>,
  onHover: (slotId: string | null) => void,
) {
  const drag = useRef<DragState>({ active: false, topSlotId: null, bottomSlotId: null, startY: 0 })

  const onPointerMove = useCallback((localY: number) => {
    const hit = hitTestZonesTrack(track.slots, localY, depthFrom, pixelsPerUnit)
    onHover(hit.kind === 'slot' ? (hit.slotId ?? null) : null)
  }, [track.slots, depthFrom, pixelsPerUnit, onHover])

  const onPointerDown = useCallback((localY: number) => {
    const hit = hitTestZonesTrack(track.slots, localY, depthFrom, pixelsPerUnit)
    if (hit.kind === 'boundary') {
      drag.current = {
        active: true,
        topSlotId: hit.boundaryAboveSlotId ?? null,
        bottomSlotId: hit.boundaryBelowSlotId ?? null,
        startY: localY,
      }
    }
  }, [track.slots, depthFrom, pixelsPerUnit])

  const onPointerUp = useCallback((localY: number) => {
    const d = drag.current
    if (!d.active) return
    drag.current = { active: false, topSlotId: null, bottomSlotId: null, startY: 0 }
    if (!d.topSlotId || !d.bottomSlotId) return
    const newMd = depthFrom + localY / pixelsPerUnit
    onEdit([buildResizeBoundaryOp(d.topSlotId, d.bottomSlotId, newMd)], 0)
  }, [depthFrom, pixelsPerUnit, onEdit])

  const onDoubleClick = useCallback((localY: number) => {
    const hit = hitTestZonesTrack(track.slots, localY, depthFrom, pixelsPerUnit)
    if (hit.kind !== 'slot' || !hit.slotId) return
    const splitMd = depthFrom + localY / pixelsPerUnit
    onEdit([buildSplitOp(hit.slotId, splitMd)], 0)
  }, [track.slots, depthFrom, pixelsPerUnit, onEdit])

  return { onPointerMove, onPointerDown, onPointerUp, onDoubleClick }
}
