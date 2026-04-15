import { useEffect } from 'react'
import { useProjectStore } from '../../../shared/stores/projectStore'
import { DATASET_DRAG_MIME, type DatasetDragPayload } from '../../../shared/types/drag'
import { useZoneCreatorDataset, useZoneCreatorWell, useZoneCreatorActions } from './zoneCreatorStore'
import { useWellZoneDatasets, useZonesTrackStore } from '../zonesTrackStore'

interface Props {
  onRequestCreate: () => void
}

export function ZoneCreatorDatasetPicker({ onRequestCreate }: Props) {
  const wellId = useZoneCreatorWell()
  const selectedDatasetId = useZoneCreatorDataset()
  const wells = useProjectStore((s) => s.wells)
  const { setDataset } = useZoneCreatorActions()
  const loadDatasetsForWell = useZonesTrackStore((s) => s.loadDatasetsForWell)
  const datasets = useWellZoneDatasets(wellId ?? '')
  const wellName = wells.find((item) => item.well_id === wellId)?.well_name ?? ''

  useEffect(() => {
    if (wellId) void loadDatasetsForWell(wellId).catch(() => undefined)
  }, [wellId, loadDatasetsForWell])

  useEffect(() => {
    if (datasets.length === 0) {
      if (selectedDatasetId) setDataset(null)
      return
    }
    if (datasets.length === 0) return
    if (selectedDatasetId && datasets.some((item) => item.id === selectedDatasetId)) return
    setDataset(datasets[0].id)
  }, [datasets, selectedDatasetId, setDataset])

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
            draggable
            onDragStart={(event) => {
              const payload: DatasetDragPayload = { datasetId: ds.id, datasetName: ds.name, datasetType: 'zonation', wellId, wellName }
              event.dataTransfer.effectAllowed = 'copy'
              event.dataTransfer.setData(DATASET_DRAG_MIME, JSON.stringify(payload))
              event.dataTransfer.setData('text/plain', ds.name)
            }}
          >
            {ds.name}
          </button>
        ))}
      </div>
    </div>
  )
}
