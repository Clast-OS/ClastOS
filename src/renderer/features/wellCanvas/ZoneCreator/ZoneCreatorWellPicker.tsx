import type { ChangeEvent } from 'react'
import { useProjectStore } from '../../../shared/stores/projectStore'
import { useZoneCreatorActions } from './zoneCreatorStore'

export function ZoneCreatorWellPicker() {
  const wells = useProjectStore((s) => s.wells)
  const { setWell } = useZoneCreatorActions()

  function handleChange(e: ChangeEvent<HTMLSelectElement>) {
    setWell(e.target.value || null)
  }

  return (
    <div className="px-2 py-1">
      <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
        Well
      </label>
      <select
        className="w-full bg-slate-900 border border-slate-700 text-slate-200 text-xs rounded px-2 py-1 focus:outline-none focus:border-slate-500"
        onChange={handleChange}
        defaultValue=""
      >
        <option value="">— select well —</option>
        {wells.map((w) => (
          <option key={w.well_id} value={w.well_id}>
            {w.well_name}
          </option>
        ))}
      </select>
    </div>
  )
}
