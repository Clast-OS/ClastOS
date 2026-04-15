import { useState } from 'react'
import { useProjectStore } from '../../../shared/stores/projectStore'
import { useZoneCreatorActiveSlot, useZoneCreatorDataset } from './zoneCreatorStore'
import { useLoadedZoneDataset, useZonesTrackStore } from '../zonesTrackStore'
import { postZoneEdit } from '../zonesApi'
import { buildRenameOp } from '../trackTypes/zonesTrackGestures'

export function ZoneCreatorSlotInspector() {
  const slotId = useZoneCreatorActiveSlot()
  const datasetId = useZoneCreatorDataset()
  const refreshProjectBrowser = useProjectStore((s) => s.refreshProjectBrowser)
  const dataset = useLoadedZoneDataset(datasetId ?? '')
  const loadDataset = useZonesTrackStore((s) => s.loadDataset)
  const loadDatasetsForWell = useZonesTrackStore((s) => s.loadDatasetsForWell)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')

  const slot = dataset?.slots.find((s) => s.id === slotId)
  if (!slot || !datasetId) return null

  function startEdit() {
    setDraft(slot!.zone_name ?? '')
    setEditing(true)
  }

  async function confirmEdit() {
    if (!slotId || !dataset) return
    setEditing(false)
    await postZoneEdit(datasetId!, [buildRenameOp(slotId, draft || null)], dataset.seq)
    await loadDataset(datasetId!)
    await loadDatasetsForWell(dataset.well_id)
    await refreshProjectBrowser()
  }

  function cancelEdit() {
    setEditing(false)
  }

  return (
    <div className="px-2 py-2 border-t border-slate-800 space-y-2">
      <div className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Slot</div>
      <div className="space-y-1 text-xs text-slate-300">
        <div className="flex gap-1 items-center">
          <span className="text-slate-500 w-12 shrink-0">Name</span>
          {editing ? (
            <input
              autoFocus
              className="flex-1 bg-slate-900 border border-slate-600 rounded px-1 py-0.5 text-xs focus:outline-none"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') confirmEdit(); if (e.key === 'Escape') cancelEdit() }}
              onBlur={confirmEdit}
            />
          ) : (
            <span className="flex-1 cursor-pointer hover:text-white" onClick={startEdit}>
              {slot.zone_name ?? <em className="text-slate-500">unnamed</em>}
            </span>
          )}
        </div>
        <div className="flex gap-1"><span className="text-slate-500 w-12 shrink-0">Top</span><span>{slot.top_md.toFixed(2)}</span></div>
        <div className="flex gap-1"><span className="text-slate-500 w-12 shrink-0">Base</span><span>{slot.base_md.toFixed(2)}</span></div>
        {slot.color && (
          <div className="flex gap-1 items-center"><span className="text-slate-500 w-12 shrink-0">Color</span>
            <span className="w-4 h-4 rounded" style={{ background: slot.color }} />
            <span>{slot.color}</span>
          </div>
        )}
      </div>
    </div>
  )
}
