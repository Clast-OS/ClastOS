import { useCallback, useEffect, useMemo, useState } from 'react'
import { useProjectStore } from '../../../shared/stores/projectStore'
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
  const refreshProjectBrowser = useProjectStore((s) => s.refreshProjectBrowser)
  const dataset = useLoadedZoneDataset(datasetId)
  const [showUnnamed, setShowUnnamed] = useState(false)
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null)
  const loadDataset = useZonesTrackStore((s) => s.loadDataset)
  const loadDatasetsForWell = useZonesTrackStore((s) => s.loadDatasetsForWell)

  useEffect(() => {
    void loadDataset(datasetId).catch(() => undefined)
  }, [datasetId, loadDataset])

  const topLevelSlots = (dataset?.slots ?? [])
    .filter((s) => !s.parent_slot_id)
    .sort((a, b) => a.top_md - b.top_md)
  const visibleSlots = useMemo(() => (
    showUnnamed ? topLevelSlots : topLevelSlots.filter((slot) => Boolean(slot.zone_name))
  ), [showUnnamed, topLevelSlots])

  const actions = useLinkedBoundaries(topLevelSlots)

  useEffect(() => {
    if (!menu) return undefined
    const handleClick = () => setMenu(null)
    window.addEventListener('click', handleClick)
    return () => window.removeEventListener('click', handleClick)
  }, [menu])

  const commit = useCallback(async (ops: ZoneEditOp[]) => {
    if (!dataset) return
    await postZoneEdit(datasetId, ops, dataset.seq)
    await loadDataset(datasetId)
    if (dataset.well_id) await loadDatasetsForWell(dataset.well_id)
    await refreshProjectBrowser()
  }, [dataset, datasetId, loadDataset, loadDatasetsForWell, refreshProjectBrowser])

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
          {visibleSlots.length} zone{visibleSlots.length !== 1 ? 's' : ''}
        </span>
        <div className="flex gap-1">
          <button type="button" onClick={autoColor}
            className="text-[10px] text-slate-400 hover:text-white transition-colors px-1">Auto-color</button>
          <button type="button" onClick={addZone}
            className="text-[10px] text-purple-400 hover:text-purple-300 transition-colors px-1">+ Add</button>
        </div>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_64px_64px] gap-2 px-2 py-1 border-b border-slate-800 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
        <span>Zone Name</span>
        <span className="text-right">Top</span>
        <span className="text-right">Bottom</span>
      </div>
      <div className="flex-1 overflow-y-auto relative" onContextMenu={(event) => {
        event.preventDefault()
        setMenu({ x: event.clientX, y: event.clientY })
      }}>
        {visibleSlots.map((slot) => (
          <ZoneSlotRow key={slot.id} slot={slot}
            actions={actions} onCommit={commit} />
        ))}
        {menu && (
          <div
            className="fixed z-50 min-w-[140px] rounded-[6px] border border-slate-700 bg-slate-900 py-1 shadow-xl"
            style={{ left: menu.x, top: menu.y }}
          >
            <button
              type="button"
              className="w-full px-3 py-1 text-left text-xs text-slate-200 hover:bg-slate-800"
              onClick={() => {
                setShowUnnamed((value) => !value)
                setMenu(null)
              }}
            >
              {showUnnamed ? 'Hide unnamed zones' : 'Show unnamed zones'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
