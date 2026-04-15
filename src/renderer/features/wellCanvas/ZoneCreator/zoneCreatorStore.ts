import { create } from 'zustand'
import { useShallow } from 'zustand/react/shallow'

interface ZoneCreatorState {
  selectedWellId: string | null
  selectedDatasetId: string | null
  activeSlotId: string | null
  setWell: (wellId: string | null) => void
  setDataset: (datasetId: string | null) => void
  setActiveSlot: (slotId: string | null) => void
}

const useZoneCreatorStore = create<ZoneCreatorState>((set) => ({
  selectedWellId: null,
  selectedDatasetId: null,
  activeSlotId: null,
  setWell: (wellId) => set({ selectedWellId: wellId, selectedDatasetId: null, activeSlotId: null }),
  setDataset: (datasetId) => set({ selectedDatasetId: datasetId, activeSlotId: null }),
  setActiveSlot: (slotId) => set({ activeSlotId: slotId }),
}))

export function useZoneCreatorWell(): string | null {
  return useZoneCreatorStore((s) => s.selectedWellId)
}

export function useZoneCreatorDataset(): string | null {
  return useZoneCreatorStore((s) => s.selectedDatasetId)
}

export function useZoneCreatorActiveSlot(): string | null {
  return useZoneCreatorStore((s) => s.activeSlotId)
}

export function useZoneCreatorActions() {
  return useZoneCreatorStore(
    useShallow((s) => ({
      setWell: s.setWell,
      setDataset: s.setDataset,
      setActiveSlot: s.setActiveSlot,
    }))
  )
}

export { useZoneCreatorStore }
