// src/renderer/stores/plotInstanceStore.ts
import { create } from 'zustand'

export interface PlotInstance {
  documentId: string
  type: string
  config: unknown
  canvasId?: string | null
  scrollY?: number
  zoomLevel?: number
  selectedTrackId?: string | null
  chartId?: string
  activeChartTab?: number
  mountedAt: number
}

interface PlotInstanceState {
  instances: Record<string, PlotInstance>
  initInstance: (documentId: string, type: string, config: unknown) => void
  destroyInstance: (documentId: string) => void
  updateInstance: (documentId: string, updates: Partial<PlotInstance>) => void
  getInstance: (documentId: string) => PlotInstance | undefined
}

export const usePlotInstanceStore = create<PlotInstanceState>((set, get) => ({
  instances: {},

  initInstance: (documentId, type, config) => {
    if (get().instances[documentId]) return
    set(s => ({
      instances: {
        ...s.instances,
        [documentId]: {
          documentId,
          type,
          config,
          mountedAt: Date.now(),
          ...(type === 'well_canvas'
            ? { canvasId: (config as any)?.canvasId ?? null, scrollY: 0, zoomLevel: 1, selectedTrackId: null }
            : {}),
          ...(type === 'crossplot'
            ? { chartId: (config as any)?.chartId ?? crypto.randomUUID(), activeChartTab: 0 }
            : {}),
        },
      },
    }))
  },

  destroyInstance: (documentId) =>
    set(s => {
      const { [documentId]: _, ...rest } = s.instances
      return { instances: rest }
    }),

  updateInstance: (documentId, updates) =>
    set(s => ({
      instances: {
        ...s.instances,
        [documentId]: { ...s.instances[documentId], ...updates },
      },
    })),

  getInstance: (documentId) => get().instances[documentId],
}))
