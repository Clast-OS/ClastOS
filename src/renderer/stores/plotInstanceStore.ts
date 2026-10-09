// src/renderer/stores/plotInstanceStore.ts
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { electronStorage } from '../lib/electronStorage'

export type WellCanvasCurveSubItem = 'curve' | 'shading' | null

export interface PlotInstance {
  documentId: string
  type: string
  config: unknown
  canvasId?: string | null
  scrollY?: number
  zoomLevel?: number
  selectedTrackId?: string | null
  selectedCurveInstanceId?: string | null
  selectedCurveInstanceIds?: string[]
  selectedCurveSubItem?: WellCanvasCurveSubItem
  cursorDepth?: number | null
  crosshairEnabled?: boolean
  isPropertiesPanelOpen?: boolean
  chartId?: string
  activeChartTab?: number
  mountedAt: number
}

interface PlotInstanceState {
  hasHydrated: boolean
  instances: Record<string, PlotInstance>
  setHasHydrated: (value: boolean) => void
  initInstance: (documentId: string, type: string, config: unknown) => void
  destroyInstance: (documentId: string) => void
  updateInstance: (documentId: string, updates: Partial<PlotInstance>) => void
  getInstance: (documentId: string) => PlotInstance | undefined
}

export const usePlotInstanceStore = create<PlotInstanceState>()(
  persist(
    (set, get) => ({
      hasHydrated: false,
      instances: {},
      setHasHydrated: (value) => set({ hasHydrated: value }),

      initInstance: (documentId, type, config) => {
        if (get().instances[documentId]) return
        const baseConfig = config as Record<string, unknown> | undefined
        const newInstance: PlotInstance = {
          documentId, type, config, mountedAt: Date.now(),
          ...(type === 'well_canvas' ? { canvasId: (baseConfig?.canvasId as string | null) ?? null, scrollY: 0, zoomLevel: 1, selectedTrackId: null, selectedCurveInstanceId: null, selectedCurveInstanceIds: [], selectedCurveSubItem: null, cursorDepth: null, crosshairEnabled: true, isPropertiesPanelOpen: false } : {}),
          ...(type === 'crossplot' ? { chartId: (baseConfig?.chartId as string) ?? crypto.randomUUID(), activeChartTab: 0 } : {}),
        }
        set((s) => ({ instances: { ...s.instances, [documentId]: newInstance } }))
      },

      destroyInstance: (documentId) =>
        set((s) => {
          // eslint-disable-next-line @typescript-eslint/no-unused-vars
          const { [documentId]: _removed, ...rest } = s.instances
          return { instances: rest }
        }),

      updateInstance: (documentId, updates) =>
        set((s) => ({ instances: { ...s.instances, [documentId]: { ...s.instances[documentId], ...updates } } })),

      getInstance: (documentId) => get().instances[documentId],
    }),
    {
      name: 'clastos-plot-instances',
      version: 1,
      storage: createJSONStorage(() => electronStorage),
      partialize: (state) => ({ instances: state.instances }),
      onRehydrateStorage: () => (state) => state?.setHasHydrated(true),
    }
  )
)
