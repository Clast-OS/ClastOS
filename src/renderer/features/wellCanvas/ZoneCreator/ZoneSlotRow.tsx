import { useState } from 'react'
import type { ZoneSlot } from '../types/zoneTypes'
import { ZoneColorPicker } from './ZoneColorPicker'
import type { LinkedBoundaryActions } from './useLinkedBoundaries'

interface Props {
  slot: ZoneSlot
  actions: LinkedBoundaryActions
  onCommit: (ops: ReturnType<LinkedBoundaryActions['editName']>) => void | Promise<void>
}

export function ZoneSlotRow({ slot, actions, onCommit }: Props) {
  const [editingName, setEditingName] = useState(false)
  const [nameDraft, setNameDraft] = useState(slot.zone_name ?? '')
  const [showPicker, setShowPicker] = useState(false)

  function confirmName() {
    const ops = actions.editName(slot.id, nameDraft.trim() || null)
    if (ops.length) onCommit(ops)
    setEditingName(false)
  }

  const color = slot.color ?? '#607D8B'

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_64px_64px] gap-2 px-2 py-1 hover:bg-slate-800 group relative items-center">
      <div className="flex items-center gap-1 min-w-0">
        <div className="relative shrink-0">
        <button type="button" onClick={() => setShowPicker((v) => !v)}
          className="w-4 h-4 rounded border border-gray-600"
          style={{ backgroundColor: color }} />
        {showPicker && (
          <ZoneColorPicker currentColor={slot.color}
            onPick={(c) => { onCommit(actions.editColor(slot.id, c)); setShowPicker(false) }}
            onClose={() => setShowPicker(false)} />
        )}
        </div>
        <div className="min-w-0 flex-1">
        {editingName ? (
          <input autoFocus value={nameDraft} onChange={(e) => setNameDraft(e.target.value)}
            onBlur={confirmName}
            onKeyDown={(e) => { if (e.key === 'Enter') confirmName(); if (e.key === 'Escape') { setNameDraft(slot.zone_name ?? ''); setEditingName(false) } }}
            className="w-full bg-gray-700 text-xs text-white px-1 rounded outline-none" />
        ) : (
          <span onClick={() => { setNameDraft(slot.zone_name ?? ''); setEditingName(true) }}
            className="text-xs cursor-pointer truncate text-slate-300 hover:text-white">
            {slot.zone_name ?? <span className="italic text-slate-500">unnamed</span>}
          </span>
        )}
        </div>
      </div>
      <span className="text-[10px] text-slate-400 text-right font-mono">{slot.top_md.toFixed(1)}</span>
      <span className="text-[10px] text-slate-400 text-right font-mono">{slot.base_md.toFixed(1)}</span>
    </div>
  )
}
