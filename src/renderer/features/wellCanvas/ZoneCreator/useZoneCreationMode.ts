import { useState, useCallback } from 'react'
import { postZoneEdit } from '../zonesApi'
import { useZonesTrackStore } from '../zonesTrackStore'
import { partitionSlots } from './partitionSlots'
import type { ZoneEditOp } from '../types/zoneTypes'

interface ZoneCreationState {
  isActive: boolean
  datasetId: string | null
  wellId: string | null
  envelopeTop: number
  envelopeBase: number
  splitMds: number[]
}

export interface ZoneCreationMode {
  isActive: boolean
  activate: (envelopeTop: number, envelopeBase: number, datasetId: string, wellId: string) => void
  deactivate: () => void
  addSplit: (md: number) => Promise<void>
}

export function useZoneCreationMode(): ZoneCreationMode {
  const [state, setState] = useState<ZoneCreationState>({
    isActive: false, datasetId: null, wellId: null,
    envelopeTop: 0, envelopeBase: 5000, splitMds: [],
  })
  const loadDataset = useZonesTrackStore((s) => s.loadDataset)
  const invalidate = useZonesTrackStore((s) => s.invalidate)

  const activate = useCallback((envelopeTop: number, envelopeBase: number, datasetId: string, wellId: string) => {
    setState({ isActive: true, datasetId, wellId, envelopeTop, envelopeBase, splitMds: [] })
  }, [])

  const deactivate = useCallback(() => {
    setState((s) => ({ ...s, isActive: false }))
  }, [])

  const addSplit = useCallback(async (md: number) => {
    setState((prev) => {
      const splitMds = [...prev.splitMds, md].filter((m) => m > prev.envelopeTop && m < prev.envelopeBase).sort((a, b) => a - b)
      const next = { ...prev, splitMds }
      void applyPartition(next)
      return next
    })
    async function applyPartition(s: ZoneCreationState) {
      if (!s.datasetId || !s.wellId) return
      const specs = partitionSlots(s.envelopeTop, s.envelopeBase, s.splitMds)
      const ops: ZoneEditOp[] = [
        { op: 'replace_all', slots: specs },
      ]
      try {
        await loadDataset(s.datasetId)
        const dataset = useZonesTrackStore.getState().loadedDatasets[s.datasetId]
        await postZoneEdit(s.datasetId, ops, dataset?.seq ?? 0)
        await loadDataset(s.datasetId)
        invalidate(s.wellId)
      } catch { /* ignore mid-session errors */ }
    }
  }, [loadDataset, invalidate])

  return { isActive: state.isActive, activate, deactivate, addSplit }
}
