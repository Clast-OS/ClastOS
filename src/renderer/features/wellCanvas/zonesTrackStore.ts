import { create } from 'zustand'
import type { ZoneDatasetMeta, ZoneDataset } from './types/zoneTypes'
import { fetchZoneDatasets, fetchZoneDataset } from './zonesApi'

interface ZonesTrackState {
  datasetsByWell: Record<string, ZoneDatasetMeta[]>
  loadedDatasets: Record<string, ZoneDataset>
  loadDatasetsForWell: (wellId: string) => Promise<void>
  loadDataset: (datasetId: string) => Promise<void>
  setLoadedDataset: (dataset: ZoneDataset) => void
  invalidate: (wellId: string) => void
}

const useZonesTrackStore = create<ZonesTrackState>((set, get) => ({
  datasetsByWell: {},
  loadedDatasets: {},

  loadDatasetsForWell: async (wellId) => {
    const metas = await fetchZoneDatasets(wellId)
    set((s) => ({ datasetsByWell: { ...s.datasetsByWell, [wellId]: metas } }))
  },

  loadDataset: async (datasetId) => {
    const ds = await fetchZoneDataset(datasetId)
    set((s) => ({ loadedDatasets: { ...s.loadedDatasets, [datasetId]: ds } }))
  },

  setLoadedDataset: (dataset) => {
    set((s) => ({ loadedDatasets: { ...s.loadedDatasets, [dataset.id]: dataset } }))
  },

  invalidate: (wellId) => {
    const metas = get().datasetsByWell[wellId] ?? []
    const ids = new Set(metas.map((m) => m.id))
    set((s) => {
      const loadedDatasets = { ...s.loadedDatasets }
      ids.forEach((id) => { delete loadedDatasets[id] })
      const datasetsByWell = { ...s.datasetsByWell }
      delete datasetsByWell[wellId]
      return { datasetsByWell, loadedDatasets }
    })
    get().loadDatasetsForWell(wellId)
  },
}))

const EMPTY_DATASETS: ZoneDatasetMeta[] = []

export function useWellZoneDatasets(wellId: string): ZoneDatasetMeta[] {
  return useZonesTrackStore((s) => s.datasetsByWell[wellId] ?? EMPTY_DATASETS)
}

export function useLoadedZoneDataset(datasetId: string): ZoneDataset | undefined {
  return useZonesTrackStore((s) => s.loadedDatasets[datasetId])
}

export { useZonesTrackStore }
