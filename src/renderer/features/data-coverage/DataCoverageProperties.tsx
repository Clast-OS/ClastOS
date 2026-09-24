import { useEffect, useMemo, useState } from 'react'
import { useProjectStore } from '../../shared/stores/projectStore'
import { fetchZoneDataset, fetchZoneDatasets } from '../wellCanvas/zonesApi'
import type { ZoneDataset, ZoneDatasetMeta } from '../wellCanvas/types/zoneTypes'
import { EntityPanel } from '../workflow/editor/components/EntityPanel'
import type { PlotPropertiesProps } from '../types'

type CoverageColorMode = 'randomized' | 'monochrome' | 'coverage'

interface CoverageConfig {
  wellId?: string | null
  wellIds?: string[]
  wellNames?: string[]
  wellFilterIds?: string[]
  datasetNameFilter?: string[]
  curveNameFilter?: string[]
  zoneDatasetId?: string | null
  zoneIds?: string[]
  wellName?: string | null
  colorMode?: CoverageColorMode
}

function toggle(values: string[], value: string): string[] {
  return values.includes(value) ? values.filter((item) => item !== value) : [...values, value]
}

export default function DataCoverageProperties({ config, onConfigChange }: PlotPropertiesProps) {
  const wells = useProjectStore((state) => state.wells)
  const {
    wellId, wellName, wellIds = [], wellNames = [], wellFilterIds,
    datasetNameFilter, curveNameFilter, zoneDatasetId = null, zoneIds = [], colorMode = 'randomized',
  } = config as CoverageConfig
  const selectedWellIds = wellIds.length > 0 ? wellIds : [wellId].filter((id): id is string => Boolean(id))
  const selectedWellNames = wellNames.length > 0 ? wellNames : [wellName].filter((name): name is string => Boolean(name))
  const availableWells = selectedWellIds.map((id, index) => {
    const projectWell = wells.find((item) => item.well_id === id)
    return { id, name: projectWell?.well_name ?? selectedWellNames[index] ?? id, satisfies: true }
  })
  const availableDatasets = useMemo(() => Array.from(new Map(wells.filter((well) => selectedWellIds.includes(well.well_id)).flatMap((well) => well.datasets).map((dataset) => [dataset.name, { id: dataset.name, name: dataset.name, satisfies: true }])).values()), [selectedWellIds, wells])
  const availableCurves = useMemo(() => Array.from(new Map(wells.filter((well) => selectedWellIds.includes(well.well_id)).flatMap((well) => well.datasets).flatMap((dataset) => dataset.curves).map((curve) => [curve.name, { id: curve.name, name: curve.name, satisfies: true }])).values()), [selectedWellIds, wells])
  const [zoneDatasets, setZoneDatasets] = useState<ZoneDatasetMeta[]>([])
  const [zoneDataset, setZoneDataset] = useState<ZoneDataset | null>(null)
  const firstWellId = selectedWellIds[0]

  useEffect(() => {
    if (!firstWellId) {
      setZoneDatasets([])
      return
    }
    void fetchZoneDatasets(firstWellId).then(setZoneDatasets).catch(() => setZoneDatasets([]))
  }, [firstWellId])

  useEffect(() => {
    if (!zoneDatasetId) {
      setZoneDataset(null)
      return
    }
    void fetchZoneDataset(zoneDatasetId).then(setZoneDataset).catch(() => setZoneDataset(null))
  }, [zoneDatasetId])

  const selectedWellFilter = wellFilterIds ?? availableWells.map((item) => item.id)
  const selectedDatasetFilter = datasetNameFilter ?? availableDatasets.map((item) => item.id)
  const selectedCurveFilter = curveNameFilter ?? availableCurves.map((item) => item.id)
  const zoneRows = (zoneDataset?.slots ?? []).map((slot) => ({ id: slot.id, name: slot.zone_name ?? slot.id, satisfies: true, meta: `${slot.top_md}–${slot.base_md}` }))

  return (
    <div className="space-y-4 p-4 text-xs text-text-secondary">
      <div>
        <div className="text-[10px] uppercase tracking-widest text-text-muted">Data Coverage</div>
        <div className="mt-2 text-sm font-semibold text-text-primary">{selectedWellNames.length > 0 ? selectedWellNames.join(' · ') : 'No well selected'}</div>
        <div className="mt-1 font-jetbrains text-text-disabled">{selectedWellIds.length > 0 ? selectedWellIds.join(' · ') : 'Select Coverage from the Project Browser'}</div>
      </div>
      <label className="block">
        <span className="mb-1.5 block text-[11px] text-text-secondary">Bar colors</span>
        <select aria-label="Bar colors" value={colorMode} onChange={(event) => onConfigChange({ colorMode: event.target.value as CoverageColorMode })} className="w-full rounded-[6px] border border-borderColor bg-base px-2 py-2 text-xs text-text-primary outline-none">
          <option value="randomized">Randomized</option>
          <option value="monochrome">Monochrome</option>
          <option value="coverage">Coverage heatmap</option>
        </select>
      </label>
      <EntityPanel label="Wells" rows={availableWells} selected={selectedWellFilter} onToggle={(id) => onConfigChange({ wellFilterIds: toggle(selectedWellFilter, id) })} onSelectAll={(ids) => onConfigChange({ wellFilterIds: ids })} onClearAll={() => onConfigChange({ wellFilterIds: [] })} matchingIds={availableWells.map((item) => item.id)} />
      <EntityPanel label="Datasets" rows={availableDatasets} selected={selectedDatasetFilter} onToggle={(id) => onConfigChange({ datasetNameFilter: toggle(selectedDatasetFilter, id) })} onSelectAll={(ids) => onConfigChange({ datasetNameFilter: ids })} onClearAll={() => onConfigChange({ datasetNameFilter: [] })} matchingIds={availableDatasets.map((item) => item.id)} />
      <EntityPanel label="Curves" rows={availableCurves} selected={selectedCurveFilter} onToggle={(id) => onConfigChange({ curveNameFilter: toggle(selectedCurveFilter, id) })} onSelectAll={(ids) => onConfigChange({ curveNameFilter: ids })} onClearAll={() => onConfigChange({ curveNameFilter: [] })} matchingIds={availableCurves.map((item) => item.id)} />
      <label className="block">
        <span className="mb-1.5 block text-[11px] text-text-secondary">Zonation dataset</span>
        <select aria-label="Zonation dataset" value={zoneDatasetId ?? ''} onChange={(event) => onConfigChange({ zoneDatasetId: event.target.value || null, zoneIds: [] })} className="w-full rounded-[6px] border border-borderColor bg-base px-2 py-2 text-xs text-text-primary outline-none">
          <option value="">All depth intervals</option>
          {zoneDatasets.map((dataset) => <option key={dataset.id} value={dataset.id}>{dataset.name}</option>)}
        </select>
      </label>
      {zoneRows.length > 0 && <EntityPanel label="Zones" rows={zoneRows} selected={zoneIds} onToggle={(id) => onConfigChange({ zoneIds: toggle(zoneIds, id) })} onSelectAll={(ids) => onConfigChange({ zoneIds: ids })} onClearAll={() => onConfigChange({ zoneIds: [] })} matchingIds={zoneRows.map((item) => item.id)} />}
      <div className="rounded-[6px] border border-borderColor bg-surface p-3 leading-5">
        Filters apply to the active multi-well coverage view. Curve and dataset filters are matched by name; zone filters clip bars to selected zone intervals.
      </div>
    </div>
  )
}
