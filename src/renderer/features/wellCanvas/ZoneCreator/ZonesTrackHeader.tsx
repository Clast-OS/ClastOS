import { useEffect } from 'react'
import { useWellZoneDatasets, useZonesTrackStore } from '../zonesTrackStore'

interface Props {
  wellId: string
  currentDatasetId: string
  onDatasetChange: (datasetId: string) => void
}

export function ZonesTrackHeader({ wellId, currentDatasetId, onDatasetChange }: Props) {
  const datasets = useWellZoneDatasets(wellId)
  const loadDatasetsForWell = useZonesTrackStore((s) => s.loadDatasetsForWell)

  useEffect(() => {
    if (datasets.length === 0) loadDatasetsForWell(wellId)
  }, [wellId]) // loadDatasetsForWell is a stable Zustand action

  return (
    <div className="flex items-center px-1 h-full">
      <select
        value={currentDatasetId}
        onChange={(e) => onDatasetChange(e.target.value)}
        className="text-[10px] bg-transparent text-slate-300 border-none outline-none cursor-pointer w-full truncate"
      >
        {datasets.map((ds) => (
          <option key={ds.id} value={ds.id} className="bg-gray-900">
            {ds.name}
          </option>
        ))}
        {datasets.length === 0 && (
          <option value={currentDatasetId} className="bg-gray-900">Zones</option>
        )}
      </select>
    </div>
  )
}
