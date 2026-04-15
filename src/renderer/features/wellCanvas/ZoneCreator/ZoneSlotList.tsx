import { useCallback, useEffect } from 'react'
import { ZoneSlotRow } from './ZoneSlotRow'
import { useLinkedBoundaries } from './useLinkedBoundaries'
import { useLoadedZoneDataset, useZonesTrackStore } from '../zonesTrackStore'
import { postZoneEdit } from '../zonesApi'
import { buildRecolorOp, buildSplitOp } from '../trackTypes/zonesTrackGestures'
import { DEFAULT_PALETTE } from '../trackTypes/zonesSlotColors'
import type { ZoneEditOp } from '../types/zoneTypes'

interface Props {
  datasetId: string
}

export function ZoneSlotList({ datasetId }: Props) {
  const dataset = useLoadedZoneDataset(datasetId)
  const loadDataset = useZonesTrackStore((s) => s.loadDataset)

  useEffect(() => {
    loadDataset(datasetId)
  }, [datasetId]) // loadDataset is a stable Zustand action

  const topLevelSlots = (dataset?.slots ?? [])
    .filter((s) => !s.parent_slot_id)
    .sort((a, b) => a.top_md - b.top_md)

  const actions = useLinkedBoundaries(topLevelSlots)

  const commit = useCallback(async (ops: ZoneEditOp[]) => {
    await postZoneEdit(datasetId, ops, 0)
    await loadDataset(datasetId)
  }, [datasetId, loadDataset])

  const autoColor = useCallback(async () => {
    const ops = topLevelSlots.map((s, i) =>
      buildRecolorOp(s.id, DEFAULT_PALETTE[i % DEFAULT_PALETTE.length])
    )
    await commit(ops)
  }, [topLevelSlots, commit])

  const addZone = useCallback(async () => {
    const last = topLevelSlots[topLevelSlots.length - 1]
    if (!last) return
    const mid = (last.top_md + last.base_md) / 2
    await commit([buildSplitOp(last.id, mid)])
  }, [topLevelSlots, commit])

  if (!dataset) {
    return <div className="px-3 py-2 text-xs text-slate-500 italic">Loading…</div>
  }

  return (
    <div className="flex flex-col flex-1 overflow-hidden">
      <div className="flex items-center justify-between px-2 py-1 border-b border-slate-800">
        <span className="text-[10px] text-slate-500 uppercase tracking-wider">
          {topLevelSlots.length} zone{topLevelSlots.length !== 1 ? 's' : ''}
        </span>
        <div className="flex gap-1">
          <button type="button" onClick={autoColor}
            className="text-[10px] text-slate-400 hover:text-white transition-colors px-1">Auto-color</button>
          <button type="button" onClick={addZone}
            className="text-[10px] text-purple-400 hover:text-purple-300 transition-colors px-1">+ Add</button>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto">
        {topLevelSlots.map((slot, i) => (
          <ZoneSlotRow key={slot.id} slot={slot} isLast={i === topLevelSlots.length - 1}
            actions={actions} onCommit={commit} />
        ))}
      </div>
    </div>
  )
}
