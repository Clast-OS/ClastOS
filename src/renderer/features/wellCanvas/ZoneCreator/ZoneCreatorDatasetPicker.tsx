import { useEffect } from 'react'
import { useZoneCreatorWell, useZoneCreatorActions } from './zoneCreatorStore'
import { useWellZoneDatasets, useZonesTrackStore } from '../zonesTrackStore'

interface Props {
  onRequestCreate: () => void
}

export function ZoneCreatorDatasetPicker({ onRequestCreate }: Props) {
  const wellId = useZoneCreatorWell()
  const { setDataset } = useZoneCreatorActions()
  const loadDatasetsForWell = useZonesTrackStore((s) => s.loadDatasetsForWell)
  const datasets = useWellZoneDatasets(wellId ?? '')

  useEffect(() => {
    if (wellId) loadDatasetsForWell(wellId)
  }, [wellId, loadDatasetsForWell])

  if (!wellId) return null

  return (
    <div className="px-2 py-1">
      <div className="flex items-center justify-between mb-1">
        <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">
          Dataset
        </span>
        <button
          className="text-[10px] text-purple-400 hover:text-purple-300 transition-colors"
          onClick={onRequestCreate}
        >
          + New
        </button>
      </div>
      {datasets.length === 0 && (
        <p className="text-xs text-slate-500 italic py-1">No zone datasets.</p>
      )}
      <div className="space-y-0.5">
        {datasets.map((ds) => (
          <button
            key={ds.id}
            className="w-full text-left px-2 py-1 text-xs rounded hover:bg-slate-800 text-slate-300 hover:text-white transition-colors truncate"
            onClick={() => setDataset(ds.id)}
          >
            {ds.name}
          </button>
        ))}
      </div>
    </div>
  )
}
