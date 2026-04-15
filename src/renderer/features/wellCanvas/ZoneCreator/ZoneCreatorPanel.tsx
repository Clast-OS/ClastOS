import { Layers } from 'lucide-react'
import { ZoneCreatorWellPicker } from './ZoneCreatorWellPicker'
import { ZoneCreatorDatasetPicker } from './ZoneCreatorDatasetPicker'
import { ZoneCreatorSlotInspector } from './ZoneCreatorSlotInspector'

function handleRequestCreate() {
  // TODO: open create dataset dialog
}

export function ZoneCreatorPanel() {
  return (
    <div className="flex flex-col h-full bg-[#0D1117] text-slate-200 select-none">
      <div className="flex items-center gap-2 px-3 py-2 border-b border-slate-800 shrink-0">
        <Layers className="w-4 h-4 text-purple-400" />
        <span className="text-sm font-semibold text-slate-100">Zone Creator</span>
      </div>
      <div className="flex-1 overflow-y-auto space-y-1 py-1">
        <ZoneCreatorWellPicker />
        <ZoneCreatorDatasetPicker onRequestCreate={handleRequestCreate} />
        <ZoneCreatorSlotInspector />
      </div>
    </div>
  )
}
